use std::{
    collections::{BTreeSet, HashMap, VecDeque},
    path::PathBuf,
    sync::Arc,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tokio::{sync::Mutex, time::Instant};
use uuid::Uuid;

use super::{
    CommandError, CommandResult,
    protocol::{
        self, Action, ClipboardText, Feature, Message, NotificationAction, NotificationPost,
    },
    server::Lan,
    storage,
};

const MAX_CLIPBOARD: usize = 2048;
const HISTORY_LIMIT: usize = 100;
const FLOOD_WINDOW: Duration = Duration::from_secs(5);
const FOCUS_DURATION: Duration = Duration::from_secs(3600);

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Preferences {
    clipboard_auto: bool,
    muted: BTreeSet<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    #[serde(flatten)]
    notification: NotificationPost,
    received_at: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExchangeView {
    pub clipboard_auto: bool,
    muted: Vec<String>,
    focus_until: Option<u64>,
    notifications: Vec<Record>,
}

struct Window {
    app_name: String,
    deadline: Instant,
    count: u32,
}

#[derive(Default)]
struct Data {
    session: Option<Uuid>,
    preferences: Preferences,
    path: Option<PathBuf>,
    focus: Option<(Instant, u64)>,
    history: VecDeque<Record>,
    flood: HashMap<String, Window>,
}

impl Data {
    fn view(&self) -> ExchangeView {
        ExchangeView {
            clipboard_auto: self.preferences.clipboard_auto,
            muted: self.preferences.muted.iter().cloned().collect(),
            focus_until: self.focus.map(|(_, expires)| expires),
            notifications: self.history.iter().cloned().collect(),
        }
    }

    fn track(&mut self, notice: &NotificationPost, now: Instant) -> bool {
        if self.flood.len() >= 256 && !self.flood.contains_key(&notice.app_package) {
            return false;
        }
        let window = self
            .flood
            .entry(notice.app_package.clone())
            .or_insert_with(|| Window {
                app_name: notice.app_name.clone(),
                deadline: now + FLOOD_WINDOW,
                count: 0,
            });
        window.count = window.count.saturating_add(1);
        window.count <= 3
    }
}

pub struct Exchange {
    app: AppHandle,
    data: Mutex<Data>,
    last_received: Mutex<Option<(Uuid, String)>>,
}

impl Exchange {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            data: Mutex::default(),
            last_received: Mutex::default(),
        }
    }

    pub async fn load(&self, path: PathBuf) {
        let mut data = self.data.lock().await;
        match tokio::fs::read(&path).await {
            Ok(bytes) => {
                if let Ok(value) = serde_json::from_slice(&bytes) {
                    data.preferences = value;
                } else {
                    eprintln!("exchange_preferences_invalid");
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(_) => eprintln!("exchange_preferences_read_failed"),
        }
        data.path = Some(path);
        self.publish(&data);
    }

    fn publish(&self, data: &Data) {
        let _ = self.app.emit("lan:exchange-changed", data.view());
        if let Some(menu) = self.app.try_state::<crate::tray::TrayMenu>() {
            menu.set_exchange(data.session.is_some(), data.focus.is_some());
        }
    }

    pub async fn set_connection(&self, session: Option<Uuid>) {
        let mut data = self.data.lock().await;
        data.session = session;
        data.history.clear();
        data.flood.clear();
        self.publish(&data);
    }

    pub async fn view(&self) -> ExchangeView {
        self.data.lock().await.view()
    }

    pub async fn clear_history(&self) {
        let mut data = self.data.lock().await;
        data.history.clear();
        self.publish(&data);
    }

    pub async fn focus(&self, paused: bool) {
        let mut data = self.data.lock().await;
        data.focus = paused.then(|| {
            (
                Instant::now() + FOCUS_DURATION,
                protocol::now_ms() + 3_600_000,
            )
        });
        self.publish(&data);
    }

    pub async fn toggle_focus(&self) {
        let mut data = self.data.lock().await;
        data.focus = if data.focus.is_some() {
            None
        } else {
            Some((
                Instant::now() + FOCUS_DURATION,
                protocol::now_ms() + 3_600_000,
            ))
        };
        self.publish(&data);
    }

    pub async fn set_clipboard_auto(&self, enable: bool) -> CommandResult<()> {
        self.save_preferences(|prefs| prefs.clipboard_auto = enable)
            .await
    }

    pub async fn mute(&self, package: String, muted: bool) -> CommandResult<()> {
        if !valid_package(&package) {
            return Err(CommandError::InvalidAction);
        }
        self.save_preferences(|prefs| {
            if muted {
                prefs.muted.insert(package);
            } else {
                prefs.muted.remove(&package);
            }
        })
        .await
    }

    async fn save_preferences(&self, change: impl FnOnce(&mut Preferences)) -> CommandResult<()> {
        let mut data = self.data.lock().await;
        let path = data.path.as_ref().ok_or(CommandError::Starting)?;
        let mut next = data.preferences.clone();
        change(&mut next);
        storage::write_json(path, &next)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        data.preferences = next;
        self.publish(&data);
        Ok(())
    }

    pub async fn notification(&self, session: Uuid, notice: NotificationPost) {
        if !valid_package(&notice.app_package)
            || notice.notif_id.is_empty()
            || notice.notif_id.len() > 1024
            || notice.app_name.len() > 512
            || notice.title.len() > 1024
            || notice.body.len() > 4096
            || (notice.title.is_empty() && notice.body.is_empty())
        {
            return;
        }
        self.flush().await;
        let mut data = self.data.lock().await;
        if data.session != Some(session) || data.preferences.muted.contains(&notice.app_package) {
            return;
        }
        if data.history.iter().any(|item| item.notification == notice) {
            return;
        }
        data.history
            .retain(|item| item.notification.notif_id != notice.notif_id);
        data.history.push_front(Record {
            notification: notice.clone(),
            received_at: protocol::now_ms(),
        });
        data.history.truncate(HISTORY_LIMIT);
        self.publish(&data);
        if !notice.is_silent && data.focus.is_none() && data.track(&notice, Instant::now()) {
            let body = if notice.title.is_empty() {
                notice.body
            } else if notice.body.is_empty() {
                notice.title
            } else {
                format!("{}\n{}", notice.title, notice.body)
            };
            self.popup(notice.app_name, body);
        }
    }

    pub async fn action(
        &self,
        lan: &Lan,
        id: String,
        action: Action,
        reply: Option<String>,
    ) -> CommandResult<()> {
        let session = lan.feature_session(Feature::Notifications).await?;
        {
            let data = self.data.lock().await;
            let record = data
                .history
                .iter()
                .find(|record| record.notification.notif_id == id)
                .filter(|_| data.session == Some(session))
                .ok_or(CommandError::InvalidAction)?;
            match action {
                Action::Reply
                    if record.notification.can_reply
                        && reply
                            .as_ref()
                            .is_some_and(|text| !text.trim().is_empty() && text.len() <= 1024) => {}
                Action::Dismiss if reply.is_none() => {}
                _ => return Err(CommandError::InvalidAction),
            }
        }
        let message = Message::NotificationAction(NotificationAction {
            notif_id: id.clone(),
            action,
            reply_text: reply,
        });
        lan.send_feature(session, message).await?;
        if action == Action::Dismiss {
            let mut data = self.data.lock().await;
            if data.session == Some(session) {
                data.history.retain(|item| item.notification.notif_id != id);
                self.publish(&data);
            }
        }
        Ok(())
    }

    async fn flush(&self) {
        let mut data = self.data.lock().await;
        let now = Instant::now();
        if data.focus.is_some_and(|(until, _)| now >= until) {
            data.focus = None;
            self.publish(&data);
        }
        let focused = data.focus.is_some();
        let muted = data.preferences.muted.clone();
        data.flood.retain(|package, window| {
            if now < window.deadline {
                return true;
            }
            if window.count > 3
                && !focused
                && !muted.contains(package)
                && let Some(menu) = self.app.try_state::<crate::tray::TrayMenu>()
                && let Some(summary) = menu.summary(window.count - 3)
            {
                self.popup(window.app_name.clone(), summary);
            }
            false
        });
    }

    fn popup(&self, title: String, body: String) {
        let app = self.app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            if app
                .notification()
                .builder()
                .title(title)
                .body(body)
                .show()
                .is_err()
            {
                eprintln!("exchange_native_notification_failed");
            }
        });
    }

    pub async fn receive_clipboard(&self, session: Uuid, clip: ClipboardText) {
        if clip.mime_type != "text/plain"
            || !valid_clip(&clip.content)
            || clip.sha256 != digest(&clip.content)
        {
            return;
        }
        let mut received = self.last_received.lock().await;
        if received
            .as_ref()
            .is_some_and(|(owner, hash)| *owner == session && *hash == clip.sha256)
        {
            return;
        }
        let result = tokio::task::spawn_blocking(move || write_clipboard(clip.content)).await;
        if matches!(result, Ok(Ok(()))) {
            *received = Some((session, clip.sha256));
        }
    }

    pub fn receive_link(&self, value: String) {
        let Ok(url) = checked_url(&value) else {
            eprintln!("exchange_invalid_incoming_link");
            return;
        };
        let app = self.app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            if app.opener().open_url(url.as_str(), None::<&str>).is_err() {
                eprintln!("exchange_browser_open_failed");
            }
        });
    }
}

impl Lan {
    pub async fn send_clipboard(&self) -> CommandResult<()> {
        let session = self.feature_session(Feature::Clipboard).await?;
        let content = read_clipboard()
            .await
            .ok_or(CommandError::ClipboardUnavailable)?;
        self.send_feature(session, Message::ClipboardSync(clipboard_payload(content)))
            .await
    }

    pub async fn send_link(&self, value: String) -> CommandResult<()> {
        let url =
            checked_url(&value).inspect_err(|_| eprintln!("exchange_invalid_outgoing_link"))?;
        let session = self.feature_session(Feature::Links).await?;
        self.send_feature(
            session,
            Message::OpenUrl {
                url: url.to_string(),
            },
        )
        .await
    }

    pub async fn watch_exchange(self: Arc<Self>) {
        let mut previous = None;
        let mut observed_sequence = None;
        let mut interval = tokio::time::interval(Duration::from_millis(300));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            interval.tick().await;
            self.exchange.flush().await;
            let enabled = self.exchange.data.lock().await.preferences.clipboard_auto;
            let session = if enabled {
                self.feature_session(Feature::Clipboard).await.ok()
            } else {
                None
            };
            let Some(session) = session else {
                previous = None;
                observed_sequence = None;
                continue;
            };

            let sequence = clipboard_sequence();
            if let Some(sequence) = sequence {
                match observed_sequence.replace((session, sequence)) {
                    Some((owner, old)) if owner == session && old != sequence => {}
                    _ => continue,
                }
            }
            let last = self.exchange.last_received.lock().await;
            let Some(content) = read_clipboard().await else {
                continue;
            };
            let clip = clipboard_payload(content);
            let changed = match previous.replace((session, clip.sha256.clone())) {
                Some((owner, hash)) if owner == session => hash != clip.sha256,
                _ => sequence.is_some(),
            };
            if changed
                && !last
                    .as_ref()
                    .is_some_and(|(owner, hash)| *owner == session && *hash == clip.sha256)
            {
                let _ = self
                    .send_feature(session, Message::ClipboardSync(clip))
                    .await;
            }
        }
    }
}

fn digest(text: &str) -> String {
    hex::encode(Sha256::digest(text.as_bytes()))
}
fn valid_clip(text: &str) -> bool {
    !text.is_empty() && text.len() <= MAX_CLIPBOARD && !text.contains('\0')
}

fn clipboard_payload(content: String) -> ClipboardText {
    ClipboardText {
        sha256: digest(&content),
        content,
        mime_type: "text/plain".into(),
    }
}

fn clipboard_sequence() -> Option<u32> {
    #[cfg(windows)]
    {
        // A zero sequence means the session clipboard could not be accessed.
        let value =
            unsafe { windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber() };
        (value != 0).then_some(value)
    }
    #[cfg(not(windows))]
    None
}

fn write_clipboard(text: String) -> Result<(), arboard::Error> {
    let mut clipboard = arboard::Clipboard::new()?;
    #[cfg(windows)]
    {
        use arboard::SetExtWindows;
        clipboard.set().exclude_from_monitoring().text(text)
    }
    #[cfg(not(windows))]
    clipboard.set_text(text)
}

async fn read_clipboard() -> Option<String> {
    tokio::task::spawn_blocking(|| {
        let initial = clipboard_sequence();
        #[cfg(windows)]
        {
            use windows_sys::Win32::System::DataExchange::{
                CloseClipboard, IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW,
            };
            // Password managers can opt out of clipboard monitoring on Windows.
            let marker: Vec<u16> = "ExcludeClipboardContentFromMonitorProcessing"
                .encode_utf16()
                .chain([0])
                .collect();
            // The registered format name is NUL-terminated. Keep the check and close balanced.
            unsafe {
                if OpenClipboard(std::ptr::null_mut()) == 0 {
                    return None;
                }
                let format = RegisterClipboardFormatW(marker.as_ptr());
                let protected = format != 0 && IsClipboardFormatAvailable(format) != 0;
                let _ = CloseClipboard();
                if protected {
                    return None;
                }
            }
        }
        let text = arboard::Clipboard::new().ok()?.get_text().ok()?;
        (clipboard_sequence() == initial && valid_clip(&text)).then_some(text)
    })
    .await
    .ok()
    .flatten()
}

fn valid_package(package: &str) -> bool {
    !package.is_empty()
        && package.len() <= 255
        && package
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'_'))
}

fn checked_url(value: &str) -> CommandResult<Url> {
    if value.len() > 2048
        || value
            .chars()
            .any(|ch| ch.is_whitespace() || ch.is_control() || ch == '\\')
    {
        return Err(CommandError::InvalidLink);
    }
    let (scheme, authority) = value.split_once("://").ok_or(CommandError::InvalidLink)?;
    if !(scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https"))
        || authority.starts_with('/')
        || authority
            .split(['/', '?', '#'])
            .next()
            .is_some_and(|host| host.contains('@'))
    {
        return Err(CommandError::InvalidLink);
    }
    let url = Url::parse(value).map_err(|_| CommandError::InvalidLink)?;
    if !url.has_host() || url.as_str().len() > 2048 {
        return Err(CommandError::InvalidLink);
    }
    Ok(url)
}

#[cfg(test)]
mod tests;
