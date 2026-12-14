use std::{
    collections::{BTreeSet, HashMap, VecDeque},
    path::PathBuf,
    sync::Arc,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_opener::OpenerExt;
use tokio::{sync::Mutex, time::Instant};
use uuid::Uuid;

use super::{
    CommandError, CommandResult,
    protocol::{
        self, Action, ChatMessage, ClipboardText, Feature, Message, NotificationAction,
        NotificationPost, TwoFaDetected,
    },
    server::Lan,
    storage,
};

const MAX_CLIPBOARD: usize = 2048;
const MAX_CLIPBOARD_HISTORY: usize = 10;
const HISTORY_LIMIT: usize = 100;
const MAX_CONVERSATION_MESSAGES: usize = 30;
const MAX_ICON_CACHE: usize = 256;
const MAX_ICON_B64_LEN: usize = 12_288;
const MAX_THUMBNAIL_B64_LEN: usize = 26_000;
const MAX_CONVERSATION_KEY_LEN: usize = 256;
const MAX_TWO_FA: usize = 5;
const TWO_FA_TTL_MS: u64 = 90_000;
const FLOOD_WINDOW: Duration = Duration::from_secs(5);
const FOCUS_DURATION: Duration = Duration::from_secs(3600);

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct Preferences {
    clipboard_auto: bool,
    muted: BTreeSet<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConversationMessage {
    pub id: String,
    pub sender: String,
    pub text: String,
    pub ts: u64,
    pub from_self: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    notif_id: String,
    conversation_key: String,
    is_messaging: bool,
    app_package: String,
    app_name: String,
    title: String,
    body: String,
    messages: Vec<ConversationMessage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    thumbnail: Option<String>,
    is_silent: bool,
    can_reply: bool,
    received_at: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TwoFaRecord {
    pub id: Uuid,
    pub code: String,
    pub sender: String,
    pub app_name: String,
    pub app_package: String,
    pub received_at: u64,
    pub expires_at: u64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardHistoryItem {
    pub id: String,
    pub text: String,
    pub source: String,
    pub ts: u64,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExchangeView {
    pub clipboard_auto: bool,
    muted: Vec<String>,
    focus_until: Option<u64>,
    notifications: Vec<Record>,
    app_icons: HashMap<String, String>,
    two_fa: Vec<TwoFaRecord>,
    clipboard_history: Vec<ClipboardHistoryItem>,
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
    app_icons: HashMap<String, String>,
    two_fa: Vec<TwoFaRecord>,
    clipboard_history: VecDeque<ClipboardHistoryItem>,
    flood: HashMap<String, Window>,
}

impl Data {
    fn view(&self) -> ExchangeView {
        ExchangeView {
            clipboard_auto: self.preferences.clipboard_auto,
            muted: self.preferences.muted.iter().cloned().collect(),
            focus_until: self.focus.map(|(_, expires)| expires),
            notifications: self.history.iter().cloned().collect(),
            app_icons: self.app_icons.clone(),
            two_fa: self.two_fa.clone(),
            clipboard_history: self.clipboard_history.iter().cloned().collect(),
        }
    }

    /// RAM-only session clipboard history (max 10 items). Never persists to disk and
    /// strictly skips bare 4-8 digit 2FA codes or active 2FA entries.
    fn record_clipboard(&mut self, text: &str, source: &str, now_ms: u64) -> bool {
        let trimmed = text.trim();
        if trimmed.is_empty() || !valid_clip(text) || valid_two_fa_code(trimmed) {
            return false;
        }
        if self.two_fa.iter().any(|item| item.code == trimmed) {
            return false;
        }
        self.clipboard_history.retain(|item| item.text != text);
        self.clipboard_history.push_front(ClipboardHistoryItem {
            id: Uuid::new_v4().to_string(),
            text: text.to_owned(),
            source: source.to_owned(),
            ts: now_ms,
        });
        self.clipboard_history.truncate(MAX_CLIPBOARD_HISTORY);
        true
    }

    fn cache_icon(&mut self, notice: &NotificationPost) {
        let Some(data_uri) = sanitize_image_data_uri(
            notice.app_icon_base64.as_deref(),
            notice.app_icon_mime.as_deref(),
            MAX_ICON_B64_LEN,
        ) else {
            return;
        };
        if self.app_icons.len() >= MAX_ICON_CACHE && !self.app_icons.contains_key(&notice.app_package)
        {
            return;
        }
        self.app_icons.insert(notice.app_package.clone(), data_uri);
    }

    /// Merges an incoming notification strictly by `(app_package, conversation_key)` so separate
    /// chat contacts/groups and distinct general alerts from the same app never mix, while preserving
    /// chronological conversation history (up to 30 messages). Returns `Some((title, body))` when
    /// at least one genuinely new message was added and warrants a popup.
    fn merge_notification(&mut self, notice: NotificationPost, now_ms: u64) -> Option<(String, String)> {
        self.cache_icon(&notice);

        let is_messaging = notice.is_messaging || notice.can_reply;
        let conv_key = effective_conversation_key(&notice, is_messaging);
        let thumbnail = sanitize_image_data_uri(
            notice.thumbnail_base64.as_deref(),
            notice.thumbnail_mime.as_deref(),
            MAX_THUMBNAIL_B64_LEN,
        );
        let incoming = build_incoming_messages(&notice, now_ms);

        let match_idx = self.history.iter().position(|item| {
            item.app_package == notice.app_package && item.conversation_key == conv_key
        });

        let (mut record, added_latest) = if let Some(idx) = match_idx {
            let mut existing = self.history.remove(idx)?;
            let mut latest_added: Option<ConversationMessage> = None;
            for msg in incoming {
                let duplicate = existing.messages.iter().any(|prev| {
                    prev.id == msg.id
                        || (prev.text == msg.text
                            && ((prev.sender == msg.sender && prev.ts.abs_diff(msg.ts) <= 2_000)
                                || (prev.from_self && prev.ts.abs_diff(msg.ts) <= 10_000)))
                });
                if !duplicate {
                    latest_added = Some(msg.clone());
                    existing.messages.push(msg);
                }
            }
            if existing.messages.len() > MAX_CONVERSATION_MESSAGES {
                let excess = existing.messages.len() - MAX_CONVERSATION_MESSAGES;
                existing.messages.drain(..excess);
            }
            existing.notif_id = notice.notif_id;
            existing.is_messaging |= is_messaging;
            existing.app_name = notice.app_name;
            if !notice.title.is_empty() {
                existing.title = notice.title;
            }
            if thumbnail.is_some() {
                existing.thumbnail = thumbnail;
            }
            existing.can_reply = notice.can_reply;
            existing.is_silent = notice.is_silent;
            if let Some(last) = existing.messages.last() {
                existing.body = last.text.clone();
            } else if !notice.body.is_empty() {
                existing.body = notice.body;
            }
            if latest_added.is_some() {
                existing.received_at = now_ms;
            }
            (existing, latest_added)
        } else {
            let latest = incoming.last().cloned();
            let body = latest
                .as_ref()
                .map(|m| m.text.clone())
                .unwrap_or_else(|| notice.body.clone());
            let record = Record {
                notif_id: notice.notif_id,
                conversation_key: conv_key,
                is_messaging,
                app_package: notice.app_package,
                app_name: notice.app_name,
                title: notice.title,
                body,
                messages: incoming,
                thumbnail,
                is_silent: notice.is_silent,
                can_reply: notice.can_reply,
                received_at: now_ms,
            };
            (record, latest)
        };

        // Ensure messages never exceed cap even on brand-new payloads
        if record.messages.len() > MAX_CONVERSATION_MESSAGES {
            let excess = record.messages.len() - MAX_CONVERSATION_MESSAGES;
            record.messages.drain(..excess);
        }

        let popup_payload = added_latest.map(|msg| {
            let preview_body = if record.title.is_empty() {
                msg.text
            } else if msg.text.is_empty() {
                record.title.clone()
            } else {
                format!("{}\n{}", record.title, msg.text)
            };
            (record.app_name.clone(), preview_body)
        });

        self.history.push_front(record);
        self.history.truncate(HISTORY_LIMIT);
        popup_payload
    }

    fn append_self_reply(&mut self, notif_id: &str, reply_text: &str, now_ms: u64) -> bool {
        let Some(record) = self.history.iter_mut().find(|item| item.notif_id == notif_id) else {
            return false;
        };
        let clean = reply_text.trim();
        if clean.is_empty() {
            return false;
        }
        record.messages.push(ConversationMessage {
            id: format!("self-{}", Uuid::new_v4()),
            sender: String::new(),
            text: clean.to_owned(),
            ts: now_ms,
            from_self: true,
        });
        if record.messages.len() > MAX_CONVERSATION_MESSAGES {
            let excess = record.messages.len() - MAX_CONVERSATION_MESSAGES;
            record.messages.drain(..excess);
        }
        record.body = clean.to_owned();
        record.received_at = now_ms;
        true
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

fn sanitize_image_data_uri(raw: Option<&str>, mime: Option<&str>, max_len: usize) -> Option<String> {
    let raw = raw?;
    if raw.is_empty()
        || raw.len() > max_len
        || !raw
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='))
    {
        return None;
    }
    let clean_mime = match mime {
        Some("image/png") => "image/png",
        _ => "image/webp",
    };
    Some(format!("data:{clean_mime};base64,{raw}"))
}

fn effective_conversation_key(notice: &NotificationPost, is_messaging: bool) -> String {
    if let Some(key) = notice.conversation_key.as_deref() {
        let trimmed = key.trim();
        if !trimmed.is_empty()
            && trimmed.len() <= MAX_CONVERSATION_KEY_LEN
            && !trimmed.chars().any(char::is_control)
        {
            return trimmed.to_owned();
        }
    }
    if is_messaging {
        let norm_title = notice.title.trim().to_lowercase();
        let key_hash = message_digest(&notice.notif_id, "", "", 0);
        format!("msg:{key_hash}::{norm_title}")
    } else {
        let norm_title = notice.title.trim().to_lowercase();
        let norm_body = notice.body.trim().to_lowercase();
        format!(
            "alert:{}",
            message_digest(&notice.notif_id, &norm_title, &norm_body, 0)
        )
    }
}

fn build_incoming_messages(notice: &NotificationPost, now_ms: u64) -> Vec<ConversationMessage> {
    if !notice.messages.is_empty() {
        let mut out = Vec::with_capacity(notice.messages.len().min(MAX_CONVERSATION_MESSAGES));
        for ChatMessage { sender, text, ts } in notice.messages.iter().take(MAX_CONVERSATION_MESSAGES)
        {
            let clean_text = text.trim();
            if clean_text.is_empty() || clean_text.len() > 2048 {
                continue;
            }
            let clean_sender = sender.trim();
            let effective_ts = if *ts > 0 { *ts } else { now_ms };
            let id = message_digest(&notice.notif_id, clean_sender, clean_text, effective_ts);
            out.push(ConversationMessage {
                id,
                sender: clean_sender.to_owned(),
                text: clean_text.to_owned(),
                ts: effective_ts,
                from_self: false,
            });
        }
        if !out.is_empty() {
            return out;
        }
    }

    if !notice.body.trim().is_empty() {
        let text = notice.body.trim().to_owned();
        let id = notice
            .message_id
            .as_deref()
            .filter(|v| !v.is_empty() && v.len() <= 64)
            .map(str::to_owned)
            .unwrap_or_else(|| message_digest(&notice.notif_id, &notice.title, &text, now_ms));
        vec![ConversationMessage {
            id,
            sender: notice.title.clone(),
            text,
            ts: now_ms,
            from_self: false,
        }]
    } else {
        Vec::new()
    }
}

fn message_digest(notif_id: &str, sender: &str, text: &str, ts: u64) -> String {
    let mut hasher = Sha256::new();
    hasher.update(notif_id.as_bytes());
    hasher.update(b"\n");
    hasher.update(sender.as_bytes());
    hasher.update(b"\n");
    hasher.update(text.as_bytes());
    hasher.update(b"\n");
    hasher.update(ts.to_string().as_bytes());
    let hexed = hex::encode(hasher.finalize());
    hexed.chars().take(24).collect()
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
        data.app_icons.clear();
        data.two_fa.clear();
        data.flood.clear();
        self.publish(&data);
    }

    pub async fn view(&self) -> ExchangeView {
        self.data.lock().await.view()
    }

    pub async fn clear_history(&self) {
        let mut data = self.data.lock().await;
        data.history.clear();
        data.two_fa.clear();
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

    pub async fn mute(&self, lan: &Lan, package: String, muted: bool) -> CommandResult<()> {
        if !valid_package(&package) {
            return Err(CommandError::InvalidAction);
        }
        let sync_package = package.clone();
        self.save_preferences(|prefs| {
            if muted {
                prefs.muted.insert(package);
            } else {
                prefs.muted.remove(&package);
            }
        })
        .await?;

        // Sync mute/unmute preference to Android blacklist when connected.
        if let Ok(session) = lan.feature_session(Feature::Notifications).await {
            let _ = lan
                .send_feature(
                    session,
                    Message::NotificationAction(NotificationAction {
                        notif_id: String::new(),
                        action: if muted {
                            Action::MuteApp
                        } else {
                            Action::UnmuteApp
                        },
                        reply_text: None,
                        app_package: Some(sync_package),
                    }),
                )
                .await;
        }
        Ok(())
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
            || (notice.title.is_empty() && notice.body.is_empty() && notice.messages.is_empty())
        {
            return;
        }
        self.flush().await;
        let mut data = self.data.lock().await;
        if data.session != Some(session) || data.preferences.muted.contains(&notice.app_package) {
            return;
        }
        let silent = notice.is_silent;
        let allow_popup = !silent && data.focus.is_none() && data.track(&notice, Instant::now());
        let popup_payload = data.merge_notification(notice, protocol::now_ms());
        self.publish(&data);
        if allow_popup && let Some((title, body)) = popup_payload {
            crate::win_toast::show_toast(&self.app, title, body);
        }
    }

    pub async fn two_fa(&self, session: Uuid, incoming: TwoFaDetected) {
        if !valid_package(&incoming.app_package)
            || !valid_two_fa_code(&incoming.code)
            || incoming.sender.len() > 256
            || incoming.app_name.len() > 256
        {
            return;
        }
        self.flush().await;
        let now_ms = protocol::now_ms();
        let expires_at = incoming
            .expires_at
            .clamp(now_ms + 15_000, now_ms + TWO_FA_TTL_MS);

        let mut data = self.data.lock().await;
        if data.session != Some(session) || data.preferences.muted.contains(&incoming.app_package) {
            return;
        }
        if data
            .two_fa
            .iter()
            .any(|item| item.code == incoming.code && item.app_package == incoming.app_package)
        {
            return;
        }
        let sender = if incoming.sender.trim().is_empty() {
            incoming.app_name.clone()
        } else {
            incoming.sender.trim().to_owned()
        };
        let entry = TwoFaRecord {
            id: Uuid::new_v4(),
            code: incoming.code.clone(),
            sender: sender.clone(),
            app_name: incoming.app_name,
            app_package: incoming.app_package,
            received_at: now_ms,
            expires_at,
        };
        data.two_fa.insert(0, entry);
        data.two_fa.truncate(MAX_TWO_FA);
        let focus_active = data.focus.is_some();
        self.publish(&data);
        drop(data);

        // ZERO AUTO-COPY: show interactive Windows Toast with VaultLAN AUMID and [ Copy <code> ] button.
        if !focus_active
            && let Some(tray) = self.app.try_state::<crate::tray::TrayMenu>()
            && let Some((title, body, copy_label)) = tray.two_fa_toast(&sender, &incoming.code)
        {
            crate::win_toast::show_two_fa_toast(&self.app, title, body, incoming.code, copy_label);
        }
    }

    pub async fn copy_two_fa(&self, code: String) -> CommandResult<()> {
        if !valid_two_fa_code(&code) {
            return Err(CommandError::InvalidAction);
        }
        tokio::task::spawn_blocking(move || write_clipboard_text(code))
            .await
            .map_err(|_| CommandError::ClipboardUnavailable)?
            .map_err(|_| CommandError::ClipboardUnavailable)
    }

    pub async fn dismiss_two_fa(&self, id: Uuid) {
        let mut data = self.data.lock().await;
        let before = data.two_fa.len();
        data.two_fa.retain(|item| item.id != id);
        if data.two_fa.len() != before {
            self.publish(&data);
        }
    }

    pub async fn clipboard_history(&self) -> Vec<ClipboardHistoryItem> {
        self.data
            .lock()
            .await
            .clipboard_history
            .iter()
            .cloned()
            .collect()
    }

    pub async fn record_clipboard_entry(&self, text: &str, source: &str) {
        let mut data = self.data.lock().await;
        if data.record_clipboard(text, source, protocol::now_ms()) {
            self.publish(&data);
        }
    }

    pub async fn copy_history_item(&self, id: String) -> CommandResult<()> {
        let text = {
            let data = self.data.lock().await;
            data.clipboard_history
                .iter()
                .find(|item| item.id == id)
                .map(|item| item.text.clone())
                .ok_or(CommandError::InvalidAction)?
        };
        tokio::task::spawn_blocking(move || write_clipboard_text(text))
            .await
            .map_err(|_| CommandError::ClipboardUnavailable)?
            .map_err(|_| CommandError::ClipboardUnavailable)
    }

    pub async fn clear_clipboard_history(&self) {
        let mut data = self.data.lock().await;
        if !data.clipboard_history.is_empty() {
            data.clipboard_history.clear();
            self.publish(&data);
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
                .find(|record| record.notif_id == id)
                .filter(|_| data.session == Some(session))
                .ok_or(CommandError::InvalidAction)?;
            match action {
                Action::Reply
                    if record.can_reply
                        && reply
                            .as_ref()
                            .is_some_and(|text| !text.trim().is_empty() && text.len() <= 1024) => {}
                Action::Dismiss if reply.is_none() => {}
                _ => return Err(CommandError::InvalidAction),
            }
        }
        let optimistic_reply = if action == Action::Reply {
            reply.as_deref().map(|text| text.trim().to_owned())
        } else {
            None
        };
        let message = Message::NotificationAction(NotificationAction {
            notif_id: id.clone(),
            action,
            reply_text: reply,
            app_package: None,
        });
        lan.send_feature(session, message).await?;
        match action {
            Action::Dismiss => {
                let mut data = self.data.lock().await;
                if data.session == Some(session) {
                    data.history.retain(|item| item.notif_id != id);
                    self.publish(&data);
                }
            }
            Action::Reply => {
                if let Some(reply_text) = optimistic_reply {
                    let mut data = self.data.lock().await;
                    if data.session == Some(session)
                        && data.append_self_reply(&id, &reply_text, protocol::now_ms())
                    {
                        self.publish(&data);
                    }
                }
            }
            _ => {}
        }
        Ok(())
    }

    async fn flush(&self) {
        let mut data = self.data.lock().await;
        let now = Instant::now();
        let now_ms = protocol::now_ms();
        let mut changed = false;

        if data.focus.is_some_and(|(until, _)| now >= until) {
            data.focus = None;
            changed = true;
        }
        let before_2fa = data.two_fa.len();
        data.two_fa.retain(|item| item.expires_at > now_ms);
        if data.two_fa.len() != before_2fa {
            changed = true;
        }
        if changed {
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
                crate::win_toast::show_toast(&self.app, window.app_name.clone(), summary);
            }
            false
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
        let recorded = clip.content.clone();
        let result = tokio::task::spawn_blocking(move || write_clipboard_text(clip.content)).await;
        if matches!(result, Ok(Ok(()))) {
            *received = Some((session, clip.sha256));
            drop(received);
            self.record_clipboard_entry(&recorded, "phone").await;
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

    pub fn open_notification_url(&self, value: String) -> CommandResult<()> {
        let url = checked_url(&value)?;
        let app = self.app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            if app.opener().open_url(url.as_str(), None::<&str>).is_err() {
                eprintln!("exchange_notification_link_open_failed");
            }
        });
        Ok(())
    }
}

impl Lan {
    pub async fn send_clipboard(&self) -> CommandResult<()> {
        let session = self.feature_session(Feature::Clipboard).await?;
        let content = read_clipboard()
            .await
            .ok_or(CommandError::ClipboardUnavailable)?;
        let recorded = content.clone();
        self.send_feature(session, Message::ClipboardSync(clipboard_payload(content)))
            .await?;
        self.exchange.record_clipboard_entry(&recorded, "pc").await;
        Ok(())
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
                let recorded = clip.content.clone();
                if self
                    .send_feature(session, Message::ClipboardSync(clip))
                    .await
                    .is_ok()
                {
                    drop(last);
                    self.exchange.record_clipboard_entry(&recorded, "pc").await;
                }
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
fn valid_two_fa_code(code: &str) -> bool {
    (4..=8).contains(&code.len()) && code.bytes().all(|b| b.is_ascii_digit())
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

pub(crate) fn write_clipboard_text(text: String) -> Result<(), arboard::Error> {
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
