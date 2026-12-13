use std::{sync::Arc, time::Duration};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tokio::{
    sync::{Mutex, Notify},
    time::sleep,
};
use tokio_util::sync::CancellationToken;

use crate::lan::{CommandError, CommandResult, protocol::SleepTimerMode};

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepTimerView {
    pub active: bool,
    pub mode: Option<SleepTimerMode>,
    pub remaining_sec: u32,
    pub total_sec: u32,
}

#[derive(Default)]
struct Inner {
    view: SleepTimerView,
    token: Option<CancellationToken>,
}

pub struct SleepTimer {
    app: AppHandle,
    context_notify: Arc<Notify>,
    inner: Arc<Mutex<Inner>>,
}

impl SleepTimer {
    pub fn new(app: AppHandle, context_notify: Arc<Notify>) -> Self {
        Self {
            app,
            context_notify,
            inner: Arc::new(Mutex::default()),
        }
    }

    pub async fn view(&self) -> SleepTimerView {
        self.inner.lock().await.view.clone()
    }

    pub async fn remaining_sec(&self) -> Option<u32> {
        let guard = self.inner.lock().await;
        guard.view.active.then_some(guard.view.remaining_sec)
    }

    pub async fn cancel(&self) {
        let mut guard = self.inner.lock().await;
        if let Some(old) = guard.token.take() {
            old.cancel();
        }
        if guard.view.active {
            guard.view = SleepTimerView::default();
            let _ = self.app.emit("lan:sleep-timer", guard.view.clone());
            self.context_notify.notify_one();
        }
    }

    pub async fn set(&self, minutes: u16, mode: SleepTimerMode) -> CommandResult<()> {
        if !valid_minutes(minutes) {
            return Err(CommandError::InvalidAction);
        }
        let total_sec = u32::from(minutes) * 60;
        let token = CancellationToken::new();
        {
            let mut guard = self.inner.lock().await;
            if let Some(old) = guard.token.take() {
                old.cancel();
            }
            guard.view = SleepTimerView {
                active: true,
                mode: Some(mode),
                remaining_sec: total_sec,
                total_sec,
            };
            guard.token = Some(token.clone());
            let _ = self.app.emit("lan:sleep-timer", guard.view.clone());
        }
        self.context_notify.notify_one();

        let app = self.app.clone();
        let inner = self.inner.clone();
        let notify = self.context_notify.clone();
        tokio::spawn(async move {
            let mut remaining = total_sec;
            let mut warned = false;
            while remaining > 0 {
                tokio::select! {
                    biased;
                    _ = token.cancelled() => return,
                    _ = sleep(Duration::from_secs(1)) => {}
                }
                remaining = remaining.saturating_sub(1);
                {
                    let mut guard = inner.lock().await;
                    if token.is_cancelled() || !guard.view.active {
                        return;
                    }
                    guard.view.remaining_sec = remaining;
                    let _ = app.emit("lan:sleep-timer", guard.view.clone());
                }

                // Trigger native Windows Toast warning at 30 seconds remaining so user can cancel safely.
                if remaining == 30 && !warned {
                    warned = true;
                    if let Some((title, body)) = app
                        .try_state::<crate::tray::TrayMenu>()
                        .and_then(|tray| tray.sleep_timer_toast())
                    {
                        crate::win_toast::show_toast(&app, title, body);
                    }
                }

                // Sync countdown to Android smoothly (every 10s, or every 5s in final 30s, and on 0)
                if remaining == 0
                    || (remaining <= 30 && remaining.is_multiple_of(5))
                    || remaining.is_multiple_of(10)
                {
                    notify.notify_one();
                }
            }

            {
                let mut guard = inner.lock().await;
                if token.is_cancelled() || !guard.view.active {
                    return;
                }
                guard.view = SleepTimerView::default();
                guard.token = None;
                let _ = app.emit("lan:sleep-timer", guard.view.clone());
            }
            notify.notify_one();

            let _ = tokio::task::spawn_blocking(move || match mode {
                SleepTimerMode::Sleep => crate::input::sleep_pc(),
                SleepTimerMode::DisplayOff => crate::input::display_off(),
                SleepTimerMode::Lock => crate::input::lock(),
            })
            .await;
        });

        Ok(())
    }
}

pub fn valid_minutes(minutes: u16) -> bool {
    matches!(minutes, 15 | 30 | 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_allowlisted_sleep_timer_durations_are_accepted() {
        assert!(valid_minutes(15));
        assert!(valid_minutes(30));
        assert!(valid_minutes(60));
        assert!(!valid_minutes(0));
        assert!(!valid_minutes(5));
        assert!(!valid_minutes(45));
        assert!(!valid_minutes(120));
    }
}
