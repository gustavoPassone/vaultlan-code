use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use uuid::{Uuid, Version};

pub const MAX_MESSAGE: usize = 16 * 1024;

#[derive(Debug, Deserialize, PartialEq, Serialize)]
pub struct Envelope {
    pub id: Uuid,
    pub ts: u64,
    #[serde(flatten)]
    pub message: Message,
}

impl Envelope {
    pub fn new(message: Message) -> Self {
        Self {
            id: Uuid::new_v4(),
            ts: now_ms(),
            message,
        }
    }

    pub fn parse(input: &str) -> Option<Self> {
        let message: Self = serde_json::from_str(input).ok()?;
        (input.len() <= MAX_MESSAGE && is_v4(message.id)).then_some(message)
    }
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(tag = "type", content = "payload", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Message {
    PairRequest(PairRequest),
    PairChallenge(PairChallenge),
    PairConfirm {
        #[serde(rename = "sessionId")]
        session_id: Option<Uuid>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        features: Vec<Feature>,
    },
    PairReject {
        #[serde(rename = "sessionId")]
        session_id: Option<Uuid>,
        reason: Reject,
    },
    Ping {
        #[serde(rename = "sentAt")]
        sent_at: u64,
    },
    Pong {
        #[serde(rename = "pingId")]
        ping_id: Uuid,
        #[serde(rename = "sentAt")]
        sent_at: u64,
    },
    DeviceStatus(DeviceStatus),
    NotificationPost(NotificationPost),
    NotificationAction(NotificationAction),
    TwoFaDetected(TwoFaDetected),
    ClipboardSync(ClipboardText),
    OpenUrl {
        url: String,
    },
    FileOffer(FileOffer),
    FileAccept(FileAccept),
    FileReject(FileReject),
    FileProgress(FileProgress),
    FileComplete(FileId),
    FileCancel(FileId),
    MediaState(MediaState),
    MediaCommand(MediaCommand),
    RingDevice {
        active: bool,
    },
    InputEvent(InputEvent),
    InputState {
        enabled: bool,
    },
    ActiveWindowState(ActiveWindowState),
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PairRequest {
    pub device_id: Uuid,
    pub device_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pin: Option<String>,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PairChallenge {
    pub session_id: Uuid,
    pub desktop_id: Uuid,
    pub desktop_name: String,
    pub expires_at: u64,
    pub nonce: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Reject {
    Declined,
    Expired,
    Invalid,
    Busy,
    PairRequired,
    Revoked,
    Disconnected,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceStatus {
    pub battery_level: u8,
    pub is_charging: bool,
    pub device_name: String,
    pub free_storage_bytes: u64,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub features: Vec<Feature>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Feature {
    Notifications,
    Clipboard,
    Links,
    Transfer,
    Media,
    Input,
    Ring,
    #[serde(other)]
    Unknown,
}

pub const FEATURES: [Feature; 7] = [
    Feature::Notifications,
    Feature::Clipboard,
    Feature::Links,
    Feature::Transfer,
    Feature::Media,
    Feature::Input,
    Feature::Ring,
];

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOffer {
    pub transfer_id: Uuid,
    pub file_name: String,
    pub size_bytes: u64,
    pub sha256: String,
    pub chunk_size: u64,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileAccept {
    pub transfer_id: Uuid,
    pub resume_offset: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transfer_path: Option<String>,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileId {
    pub transfer_id: Uuid,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileProgress {
    pub transfer_id: Uuid,
    pub bytes_transferred: u64,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum FileFailure {
    InsufficientStorage,
    Invalid,
    Busy,
    IoError,
    Integrity,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReject {
    pub transfer_id: Uuid,
    pub reason: FileFailure,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MediaEndpoint {
    Desktop,
    Android,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MediaUnavailableReason {
    PermissionRequired,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source: Option<MediaEndpoint>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub is_playing: bool,
    pub volume_percent: u8,
    pub is_muted: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unavailable_reason: Option<MediaUnavailableReason>,
}

impl MediaState {
    pub fn is_from_android(&self) -> bool {
        matches!(self.source, Some(MediaEndpoint::Android))
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(tag = "command", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MediaAction {
    PlayPause,
    Next,
    Prev,
    VolumeSet {
        #[serde(rename = "volumePercent")]
        volume_percent: u8,
    },
    MuteToggle,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaCommand {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<MediaEndpoint>,
    #[serde(flatten)]
    pub action: MediaAction,
}

impl MediaCommand {
    /// Anti-loop guard: Desktop executes commands targeting DESKTOP (or omitted target from legacy peers),
    /// and strictly rejects commands targeting ANDROID.
    pub fn targets_desktop(&self) -> bool {
        !matches!(self.target, Some(MediaEndpoint::Android))
    }

    pub fn for_android(action: MediaAction) -> Self {
        Self {
            target: Some(MediaEndpoint::Android),
            action,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ActiveWindowCategory {
    Presentation,
    Meeting,
    Media,
    #[default]
    General,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveWindowState {
    pub category: ActiveWindowCategory,
    pub app_label: String,
    pub is_mic_muted: bool,
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum InputEvent {
    MouseMove {
        dx: i32,
        dy: i32,
    },
    MouseClick {
        button: Button,
    },
    Scroll {
        dy: i32,
    },
    KeyText {
        text: String,
    },
    Macro {
        #[serde(rename = "macroId")]
        macro_id: Macro,
    },
}

#[derive(Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Button {
    Left,
    Right,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(try_from = "String", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Macro {
    LockPc,
    SleepPc,
    DisplayOff,
    SlideStart,
    SlideNext,
    SlidePrev,
    SlideBlackScreen,
    SlideExit,
    NavBack,
    NavForward,
    TabPrev,
    TabNext,
    ToggleFullscreen,
    SwitchWindow,
    ShowDesktop,
    MuteMic,
    Screenshot,
    OpenCalc,
    OpenTaskManager,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum MacroError {
    #[error("Macro identifier is not in the allowlist")]
    UnknownMacro,
}

impl Macro {
    pub fn parse(id: &str) -> Result<Self, MacroError> {
        match id {
            "LOCK_PC" => Ok(Self::LockPc),
            "SLEEP_PC" => Ok(Self::SleepPc),
            "DISPLAY_OFF" => Ok(Self::DisplayOff),
            "SLIDE_START" => Ok(Self::SlideStart),
            "SLIDE_NEXT" => Ok(Self::SlideNext),
            "SLIDE_PREV" => Ok(Self::SlidePrev),
            "SLIDE_BLACK_SCREEN" => Ok(Self::SlideBlackScreen),
            "SLIDE_EXIT" => Ok(Self::SlideExit),
            "NAV_BACK" => Ok(Self::NavBack),
            "NAV_FORWARD" => Ok(Self::NavForward),
            "TAB_PREV" => Ok(Self::TabPrev),
            "TAB_NEXT" => Ok(Self::TabNext),
            "TOGGLE_FULLSCREEN" => Ok(Self::ToggleFullscreen),
            "SWITCH_WINDOW" => Ok(Self::SwitchWindow),
            "SHOW_DESKTOP" => Ok(Self::ShowDesktop),
            "MUTE_MIC" => Ok(Self::MuteMic),
            "SCREENSHOT" => Ok(Self::Screenshot),
            "OPEN_CALC" => Ok(Self::OpenCalc),
            "OPEN_TASK_MANAGER" => Ok(Self::OpenTaskManager),
            _ => Err(MacroError::UnknownMacro),
        }
    }
}

impl TryFrom<String> for Macro {
    type Error = MacroError;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        Self::parse(&value)
    }
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub sender: String,
    pub text: String,
    pub ts: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationPost {
    pub notif_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message_id: Option<String>,
    pub app_package: String,
    pub app_name: String,
    pub title: String,
    pub body: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub messages: Vec<ChatMessage>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_icon_base64: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_icon_mime: Option<String>,
    pub is_silent: bool,
    pub can_reply: bool,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TwoFaDetected {
    pub code: String,
    pub sender: String,
    pub app_name: String,
    pub app_package: String,
    pub expires_at: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotificationAction {
    pub notif_id: String,
    pub action: Action,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reply_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub app_package: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Action {
    Dismiss,
    Reply,
    MuteApp,
    UnmuteApp,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardText {
    pub mime_type: String,
    pub content: String,
    pub sha256: String,
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|duration| u64::try_from(duration.as_millis()).ok())
        .unwrap_or_default()
}

pub fn is_v4(id: Uuid) -> bool {
    id.get_version() == Some(Version::Random)
}

pub fn clean_name(name: &str) -> Option<String> {
    let name = name.trim();
    (!name.is_empty() && name.chars().count() <= 96 && !name.chars().any(char::is_control))
        .then(|| name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn shared_device_status_envelope() -> Result<(), Box<dyn std::error::Error>> {
        let json = r#"{"id":"b983e81d-ef97-433b-a2c5-5870c8967cbe","ts":1765210000123,"type":"DEVICE_STATUS","payload":{"batteryLevel":84,"isCharging":false,"deviceName":"Galaxy S24","freeStorageBytes":42000000000}}"#;
        let envelope = Envelope::parse(json).ok_or("invalid envelope")?;
        assert_eq!(
            envelope.message,
            Message::DeviceStatus(DeviceStatus {
                battery_level: 84,
                is_charging: false,
                device_name: "Galaxy S24".into(),
                free_storage_bytes: 42_000_000_000,
                features: Vec::new(),
            })
        );
        assert_eq!(
            serde_json::to_value(envelope)?,
            serde_json::from_str::<Value>(json)?
        );
        assert!(Envelope::parse(&json.replace("DEVICE_STATUS", "UNKNOWN")).is_none());
        Ok(())
    }
}
