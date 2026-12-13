use std::{sync::Arc, time::Duration};

use sysinfo::{CpuRefreshKind, MemoryRefreshKind, RefreshKind, System};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::lan::{
    protocol::{self, Message, SystemStats},
    server::Lan,
};

struct ActiveSubscription {
    session: Uuid,
    cancel: CancellationToken,
}

/// On-demand PC hardware monitor with strictly ZERO overhead when unsubscribed.
/// No `sysinfo::System` instance or timer exists in memory unless Android explicitly sends
/// `SYSTEM_STATS_SUBSCRIBE { active: true }`.
#[derive(Default)]
pub struct SystemStatsMonitor {
    active: Mutex<Option<ActiveSubscription>>,
}

impl SystemStatsMonitor {
    pub async fn set_subscribed(&self, lan: Arc<Lan>, session: Uuid, active: bool) {
        let mut guard = self.active.lock().await;
        if !active {
            if let Some(current) = guard.take() {
                current.cancel.cancel();
            }
            return;
        }
        if let Some(current) = guard.as_ref()
            && current.session == session
            && !current.cancel.is_cancelled()
        {
            return;
        }
        if let Some(previous) = guard.take() {
            previous.cancel.cancel();
        }
        let cancel = CancellationToken::new();
        *guard = Some(ActiveSubscription {
            session,
            cancel: cancel.clone(),
        });
        drop(guard);

        tokio::spawn(async move {
            run_loop(lan, session, cancel).await;
        });
    }

    pub async fn disconnected(&self, session: Uuid) {
        let mut guard = self.active.lock().await;
        if guard
            .as_ref()
            .is_some_and(|current| current.session == session)
            && let Some(current) = guard.take()
        {
            current.cancel.cancel();
        }
    }
}

async fn run_loop(lan: Arc<Lan>, session: Uuid, cancel: CancellationToken) {
    let host_label = hostname::get()
        .ok()
        .and_then(|n| protocol::clean_name(&n.to_string_lossy()))
        .unwrap_or_else(|| "Windows PC".to_owned());

    // Keep `System` entirely inside this task so zero memory is retained while idle.
    let refresh = RefreshKind::nothing()
        .with_cpu(CpuRefreshKind::nothing().with_cpu_usage())
        .with_memory(MemoryRefreshKind::nothing().with_ram());
    let mut sys = System::new_with_specifics(refresh);
    sys.refresh_cpu_usage();

    // Wait minimum CPU delta window before first sample so CPU % is accurate immediately.
    tokio::select! {
        biased;
        _ = cancel.cancelled() => return,
        _ = tokio::time::sleep(Duration::from_millis(250)) => {}
    }

    let mut interval = tokio::time::interval(Duration::from_secs(2));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

    loop {
        if cancel.is_cancelled() {
            break;
        }
        let host = host_label.clone();
        let (next_sys, sample) = match tokio::task::spawn_blocking(move || {
            sys.refresh_cpu_usage();
            sys.refresh_memory();
            let cpu = sys.global_cpu_usage().clamp(0.0, 100.0);
            let rounded_cpu = (cpu * 10.0).round() / 10.0;
            let sample = SystemStats {
                cpu_percent: rounded_cpu,
                ram_used_bytes: sys.used_memory(),
                ram_total_bytes: sys.total_memory(),
                uptime_sec: System::uptime(),
                hostname: host,
            };
            (sys, sample)
        })
        .await
        {
            Ok(pair) => pair,
            Err(_) => break,
        };
        sys = next_sys;

        if cancel.is_cancelled() {
            break;
        }
        if lan
            .send_feature(session, Message::SystemStats(sample))
            .await
            .is_err()
        {
            break;
        }

        tokio::select! {
            biased;
            _ = cancel.cancelled() => break,
            _ = interval.tick() => {}
        }
    }
}
