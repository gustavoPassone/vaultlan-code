use std::{sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::{
    sync::{Mutex, Notify},
    time::{Instant, sleep},
};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use super::{
    CommandError, CommandResult,
    protocol::{
        Feature, InputEvent, Macro, MediaAction, MediaCommand, MediaState, Message, PhoneCommand,
        PhoneState, SleepTimerAction, SleepTimerCommand, SleepTimerMode, valid_dial_number,
    },
    server::Lan,
    storage,
};
use crate::sleep_timer::{SleepTimer, SleepTimerView};

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Settings {
    auto_lock: bool,
    grace: u64,
    remote_control_enabled: bool,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            auto_lock: false,
            grace: 60,
            remote_control_enabled: true,
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlsView {
    auto_lock: bool,
    grace: u64,
    input: bool,
    ringing: bool,
}

struct State {
    settings: Settings,
    session: Option<Uuid>,
    input: bool,
    ringing: bool,
    android_media: Option<MediaState>,
    phone_state: Option<PhoneState>,
    lock_timer: Option<CancellationToken>,
    ring_timer: Option<CancellationToken>,
    input_window: Option<(Instant, u16)>,
}

impl Default for State {
    fn default() -> Self {
        let settings = Settings::default();
        Self {
            input: settings.remote_control_enabled,
            settings,
            session: None,
            ringing: false,
            android_media: None,
            phone_state: None,
            lock_timer: None,
            ring_timer: None,
            input_window: None,
        }
    }
}

impl State {
    fn view(&self) -> ControlsView {
        ControlsView {
            auto_lock: self.settings.auto_lock,
            grace: self.settings.grace,
            input: self.input,
            ringing: self.ringing,
        }
    }
    fn limit_input(&mut self) -> bool {
        let now = Instant::now();
        let (start, count) = self.input_window.get_or_insert((now, 0));
        if now.duration_since(*start) >= Duration::from_secs(1) {
            *start = now;
            *count = 0;
        }
        if *count >= 150 {
            return false;
        }
        *count += 1;
        true
    }
}

pub struct Controls {
    app: AppHandle,
    state: Arc<Mutex<State>>,
    context_notify: Arc<Notify>,
    sleep_timer: Arc<SleepTimer>,
}

impl Controls {
    pub fn new(app: AppHandle) -> Self {
        let context_notify = Arc::new(Notify::new());
        let sleep_timer = Arc::new(SleepTimer::new(app.clone(), context_notify.clone()));
        Self {
            app,
            state: Arc::new(Mutex::default()),
            context_notify,
            sleep_timer,
        }
    }

    pub fn context_signal(&self) -> Arc<Notify> {
        self.context_notify.clone()
    }

    pub async fn sleep_timer_view(&self) -> SleepTimerView {
        self.sleep_timer.view().await
    }

    pub async fn set_sleep_timer(&self, minutes: u16, mode: SleepTimerMode) -> CommandResult<()> {
        self.sleep_timer.set(minutes, mode).await
    }

    pub async fn cancel_sleep_timer(&self) {
        self.sleep_timer.cancel().await;
    }

    pub async fn handle_sleep_timer_command(&self, session: Uuid, cmd: SleepTimerCommand) {
        let allowed = {
            let state = self.state.lock().await;
            state.session == Some(session) && state.input
        };
        if !allowed {
            return;
        }
        match cmd.action {
            SleepTimerAction::Cancel => self.sleep_timer.cancel().await,
            SleepTimerAction::Set => {
                if let Some(minutes) = cmd.minutes {
                    let mode = cmd.mode.unwrap_or(SleepTimerMode::Sleep);
                    let _ = self.sleep_timer.set(minutes, mode).await;
                }
            }
        }
    }

    fn changed(&self, state: &State) {
        let _ = self.app.emit("lan:controls", state.view());
        if let Some(tray) = self.app.try_state::<crate::tray::TrayMenu>() {
            tray.set_ringing(state.ringing);
        }
    }

    fn path(&self) -> CommandResult<std::path::PathBuf> {
        self.app
            .path()
            .app_data_dir()
            .map(|p| p.join("controls.json"))
            .map_err(|_| CommandError::StorageFailed)
    }

    pub async fn load(&self) {
        let mut state = self.state.lock().await;
        if let Ok(path) = self.path()
            && let Ok(data) = tokio::fs::read(path).await
            && let Ok(settings) = serde_json::from_slice::<Settings>(&data)
            && valid_grace(settings.grace)
        {
            state.settings = settings;
            state.input = settings.remote_control_enabled;
        }
        self.changed(&state);
    }

    pub async fn view(&self) -> ControlsView {
        self.state.lock().await.view()
    }

    pub async fn input_enabled(&self) -> bool {
        self.state.lock().await.input
    }

    pub async fn settings(&self, auto_lock: bool, grace: u64) -> CommandResult<()> {
        if !valid_grace(grace) {
            return Err(CommandError::InvalidAction);
        }
        let mut state = self.state.lock().await;
        let next = Settings {
            auto_lock,
            grace,
            remote_control_enabled: state.settings.remote_control_enabled,
        };
        storage::write_json(&self.path()?, &next)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        state.settings = next;
        if let Some(timer) = state.lock_timer.take() {
            timer.cancel();
        }
        self.changed(&state);
        Ok(())
    }

    pub async fn connected(&self, session: Uuid) {
        let mut state = self.state.lock().await;
        state.session = Some(session);
        state.input = state.settings.remote_control_enabled;
        state.input_window = None;
        state.ringing = false;
        state.android_media = None;
        state.phone_state = None;
        if let Some(timer) = state.lock_timer.take() {
            timer.cancel();
        }
        if let Some(timer) = state.ring_timer.take() {
            timer.cancel();
        }
        self.changed(&state);
        let _ = self.app.emit("lan:android-media", Option::<MediaState>::None);
        let _ = self.app.emit("lan:phone-state", Option::<PhoneState>::None);
        self.context_notify.notify_one();
    }

    pub async fn disconnected(&self, session: Uuid, unexpected: bool) {
        let mut state = self.state.lock().await;
        if state.session != Some(session) {
            return;
        }
        state.session = None;
        state.input = state.settings.remote_control_enabled;
        state.input_window = None;
        state.ringing = false;
        state.android_media = None;
        state.phone_state = None;
        if let Some(timer) = state.ring_timer.take() {
            timer.cancel();
        }
        self.changed(&state);
        let _ = self.app.emit("lan:android-media", Option::<MediaState>::None);
        let _ = self.app.emit("lan:phone-state", Option::<PhoneState>::None);
        if !unexpected || !state.settings.auto_lock {
            return;
        }
        let timer = CancellationToken::new();
        if let Some(old) = state.lock_timer.replace(timer.clone()) {
            old.cancel();
        }
        let grace = state.settings.grace;
        let app = self.app.clone();
        let inner = self.state.clone();
        tokio::spawn(async move {
            if !wait(&timer, grace - 15).await {
                return;
            }
            if let Some(text) = app
                .try_state::<crate::tray::TrayMenu>()
                .and_then(|tray| tray.lock_warning())
            {
                crate::win_toast::show_toast(&app, app.package_info().name.clone(), text);
            }
            if !wait(&timer, 15).await {
                return;
            }
            let mut state = inner.lock().await;
            if timer.is_cancelled() || state.session.is_some() || !state.settings.auto_lock {
                return;
            }
            state.lock_timer = None;
            crate::input::lock();
        });
    }

    pub async fn input_permission(&self, lan: &Lan, enabled: bool) -> CommandResult<()> {
        let session = lan.feature_session(Feature::Input).await?;
        {
            let mut state = self.state.lock().await;
            if state.session != Some(session) {
                return Err(CommandError::SessionEnded);
            }
            let mut next = state.settings;
            next.remote_control_enabled = enabled;
            storage::write_json(&self.path()?, &next)
                .await
                .map_err(|_| CommandError::StorageFailed)?;
            state.settings = next;
            state.input = enabled;
            self.changed(&state);
        }
        lan.send_feature(session, Message::InputState { enabled })
            .await
    }

    pub async fn input_event(&self, session: Uuid, event: InputEvent) {
        let mut state = self.state.lock().await;
        if state.session == Some(session) && state.input && state.limit_input() {
            let is_mic_toggle = matches!(
                event,
                InputEvent::Macro {
                    macro_id: Macro::MuteMic
                }
            );
            drop(state);
            crate::input::apply(event).await;
            if is_mic_toggle {
                self.context_notify.notify_one();
            }
        }
    }

    pub async fn android_media(&self) -> Option<MediaState> {
        self.state.lock().await.android_media.clone()
    }

    pub async fn set_android_media(&self, session: Uuid, media: MediaState) {
        if !media.is_from_android() {
            return;
        }
        let mut state = self.state.lock().await;
        if state.session != Some(session) {
            return;
        }
        if state.android_media.as_ref() == Some(&media) {
            return;
        }
        state.android_media = Some(media.clone());
        let _ = self.app.emit("lan:android-media", Some(media));
    }

    pub async fn send_android_media(&self, lan: &Lan, action: MediaAction) -> CommandResult<()> {
        if let MediaAction::VolumeSet { volume_percent } = action
            && volume_percent > 100
        {
            return Err(CommandError::InvalidAction);
        }
        let session = lan.feature_session(Feature::Media).await?;
        lan.send_feature(
            session,
            Message::MediaCommand(MediaCommand::for_android(action)),
        )
        .await
    }

    pub async fn phone_state(&self) -> Option<PhoneState> {
        self.state.lock().await.phone_state.clone()
    }

    pub async fn set_phone_state(&self, session: Uuid, phone: PhoneState) {
        let mut state = self.state.lock().await;
        if state.session != Some(session) {
            return;
        }
        if state.phone_state.as_ref() == Some(&phone) {
            return;
        }
        state.phone_state = Some(phone.clone());
        let _ = self.app.emit("lan:phone-state", Some(phone));
    }

    pub async fn send_phone_command(&self, lan: &Lan, command: PhoneCommand) -> CommandResult<()> {
        match &command {
            PhoneCommand::SetBrightness { percent } if !(5..=100).contains(percent) => {
                return Err(CommandError::InvalidAction);
            }
            PhoneCommand::DialNumber { phone_number } if !valid_dial_number(phone_number) => {
                return Err(CommandError::InvalidAction);
            }
            _ => {}
        }
        let session = lan.feature_session(Feature::Input).await?;
        lan.send_feature(session, Message::PhoneCommand(command))
            .await
    }

    pub async fn toggle_ring(&self, lan: &Lan) -> CommandResult<()> {
        let session = lan.feature_session(Feature::Ring).await?;
        let mut state = self.state.lock().await;
        if state.session != Some(session) {
            return Err(CommandError::SessionEnded);
        }
        let active = !state.ringing;
        lan.send_feature(session, Message::RingDevice { active })
            .await?;
        self.ring_status(&mut state, active);
        Ok(())
    }

    fn ring_status(&self, state: &mut State, active: bool) {
        state.ringing = active;
        if let Some(old) = state.ring_timer.take() {
            old.cancel();
        }
        if active {
            let timer = CancellationToken::new();
            state.ring_timer = Some(timer.clone());
            let inner = self.state.clone();
            let app = self.app.clone();
            tokio::spawn(async move {
                if !wait(&timer, 46).await {
                    return;
                }
                let mut state = inner.lock().await;
                if timer.is_cancelled() {
                    return;
                }
                state.ringing = false;
                state.ring_timer = None;
                let _ = app.emit("lan:controls", state.view());
                if let Some(tray) = app.try_state::<crate::tray::TrayMenu>() {
                    tray.set_ringing(false);
                }
            });
        }
        self.changed(state);
    }

    pub async fn ring_ack(&self, session: Uuid, active: bool) {
        let mut state = self.state.lock().await;
        if state.session == Some(session) {
            self.ring_status(&mut state, active);
        }
    }
}

fn valid_grace(value: u64) -> bool {
    matches!(value, 30 | 60 | 180 | 300)
}

async fn wait(timer: &CancellationToken, seconds: u64) -> bool {
    tokio::select! {
        biased;
        _ = timer.cancelled() => false,
        _ = sleep(Duration::from_secs(seconds)) => true,
    }
}

pub async fn monitor_media(lan: Arc<Lan>) {
    let mut interval = tokio::time::interval(Duration::from_millis(500));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut sent = None;
    loop {
        interval.tick().await;
        let Ok(session) = lan.feature_session(Feature::Media).await else {
            sent = None;
            continue;
        };
        let Some(media) = crate::media::snapshot().await else {
            continue;
        };
        if sent
            .as_ref()
            .is_some_and(|(owner, value)| *owner == session && *value == media)
        {
            continue;
        }
        if lan
            .send_feature(session, Message::MediaState(media.clone()))
            .await
            .is_ok()
        {
            sent = Some((session, media));
        }
    }
}

pub async fn monitor_context(lan: Arc<Lan>) {
    let mut interval = tokio::time::interval(Duration::from_millis(1500));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let signal = lan.controls.context_signal();
    let mut sent = None;
    loop {
        tokio::select! {
            _ = interval.tick() => {}
            _ = signal.notified() => {}
        }
        let Ok(session) = lan.feature_session(Feature::Input).await else {
            sent = None;
            continue;
        };
        let remaining = lan.controls.sleep_timer.remaining_sec().await;
        let state = crate::context::snapshot(remaining).await;
        if sent
            .as_ref()
            .is_some_and(|(owner, value)| *owner == session && *value == state)
        {
            continue;
        }
        if lan
            .send_feature(session, Message::ActiveWindowState(state.clone()))
            .await
            .is_ok()
        {
            sent = Some((session, state));
        }
    }
}
