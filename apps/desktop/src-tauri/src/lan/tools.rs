use std::{
    collections::VecDeque,
    path::PathBuf,
    sync::Arc,
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Mutex;
use uuid::Uuid;

use super::{
    CommandError, CommandResult,
    exchange::write_clipboard_text,
    protocol::{
        self, BarcodeFormat, BarcodeScanRequest, BarcodeScanResult, CustomMacro, CustomMacroExec,
        CustomMacrosSync, Feature, FilePurpose, Message, ScanCaptureRequest, ScanMode,
        SystemStatsSubscribe, TeleprompterSync,
    },
    server::Lan,
    storage,
};
use crate::{custom_macros, scanner, sys_stats::SystemStatsMonitor};

const MAX_BARCODE_HISTORY: usize = 25;
const MAX_BARCODE_LEN: usize = 2048;
const MAX_SCRIPT_BYTES: usize = 12_000;
const MAX_TITLE_CHARS: usize = 120;

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum BarcodeMode {
    #[default]
    CopyOnly,
    AutoType,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanRecord {
    pub id: Uuid,
    pub file_name: String,
    pub path: String,
    pub copied_to_clipboard: bool,
    pub width: u32,
    pub height: u32,
    pub received_at: u64,
    pub preview_data_url: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BarcodeRecord {
    pub id: Uuid,
    pub value: String,
    pub format: BarcodeFormat,
    pub received_at: u64,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct TeleprompterDraft {
    pub title: String,
    pub script: String,
    pub font_size_sp: u8,
    pub auto_scroll_speed: u8,
}

impl Default for TeleprompterDraft {
    fn default() -> Self {
        Self {
            title: String::new(),
            script: String::new(),
            font_size_sp: 24,
            auto_scroll_speed: 2,
        }
    }
}

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
struct BarcodePreferences {
    mode: BarcodeMode,
    press_enter: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolsView {
    pub last_scan: Option<ScanRecord>,
    pub barcode_mode: BarcodeMode,
    pub barcode_press_enter: bool,
    pub barcode_history: Vec<BarcodeRecord>,
    pub teleprompter: TeleprompterDraft,
    pub custom_macros: Vec<CustomMacro>,
}

#[derive(Default)]
struct State {
    last_scan: Option<ScanRecord>,
    barcode_prefs: BarcodePreferences,
    barcode_history: VecDeque<BarcodeRecord>,
    teleprompter: TeleprompterDraft,
    custom_macros: Vec<CustomMacro>,
}

impl State {
    fn view(&self) -> ToolsView {
        ToolsView {
            last_scan: self.last_scan.clone(),
            barcode_mode: self.barcode_prefs.mode,
            barcode_press_enter: self.barcode_prefs.press_enter,
            barcode_history: self.barcode_history.iter().cloned().collect(),
            teleprompter: self.teleprompter.clone(),
            custom_macros: self.custom_macros.clone(),
        }
    }
}

pub struct Tools {
    app: AppHandle,
    state: Mutex<State>,
    stats: SystemStatsMonitor,
}

impl Tools {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            state: Mutex::default(),
            stats: SystemStatsMonitor::default(),
        }
    }

    fn data_file(&self, name: &str) -> CommandResult<PathBuf> {
        self.app
            .path()
            .app_data_dir()
            .map(|dir| dir.join(name))
            .map_err(|_| CommandError::StorageFailed)
    }

    fn emit(&self, state: &State) {
        let _ = self.app.emit("lan:tools-changed", state.view());
    }

    pub async fn load(&self) {
        let mut state = self.state.lock().await;
        if let Ok(path) = self.data_file("custom_macros.json")
            && let Ok(bytes) = tokio::fs::read(path).await
            && let Ok(raw) = serde_json::from_slice::<Vec<CustomMacro>>(&bytes)
            && let Ok(valid) = custom_macros::validate_macro_list(raw)
        {
            state.custom_macros = valid;
        }
        if let Ok(path) = self.data_file("teleprompter.json")
            && let Ok(bytes) = tokio::fs::read(path).await
            && let Ok(saved) = serde_json::from_slice::<TeleprompterDraft>(&bytes)
        {
            state.teleprompter = sanitize_teleprompter(saved);
        }
        if let Ok(path) = self.data_file("barcode_prefs.json")
            && let Ok(bytes) = tokio::fs::read(path).await
            && let Ok(saved) = serde_json::from_slice::<BarcodePreferences>(&bytes)
        {
            state.barcode_prefs = saved;
        }
        self.emit(&state);
    }

    pub async fn view(&self) -> ToolsView {
        self.state.lock().await.view()
    }

    pub async fn disconnected(&self, session: Uuid) {
        self.stats.disconnected(session).await;
    }

    pub async fn set_stats_subscribed(&self, lan: Arc<Lan>, session: Uuid, sub: SystemStatsSubscribe) {
        self.stats.set_subscribed(lan, session, sub.active).await;
    }

    // --- Tool 1: Scanner -> Ctrl+V ---

    pub async fn request_scan(
        &self,
        lan: &Lan,
        mode: ScanMode,
        copy_to_clipboard: bool,
    ) -> CommandResult<()> {
        let session = lan.feature_session(Feature::Transfer).await?;
        lan.send_feature(
            session,
            Message::ScanCaptureRequest(ScanCaptureRequest {
                request_id: Uuid::new_v4(),
                mode,
                copy_to_clipboard,
            }),
        )
        .await
    }

    pub async fn handle_scan_received(&self, path: PathBuf, purpose: FilePurpose) {
        let copy_to_clipboard = matches!(purpose, FilePurpose::ScanClipboard);
        let file_name = path
            .file_name()
            .and_then(|v| v.to_str())
            .unwrap_or("scan.jpg")
            .to_owned();
        let path_for_decode = path.clone();
        let processed = tokio::task::spawn_blocking(move || {
            scanner::load_and_process_scan(&path_for_decode, copy_to_clipboard)
        })
        .await;

        let (width, height, preview_data_url, copied) = match processed {
            Ok(Ok(tuple)) => tuple,
            _ => (0, 0, None, false),
        };

        let record = ScanRecord {
            id: Uuid::new_v4(),
            file_name: file_name.clone(),
            path: path.to_string_lossy().into_owned(),
            copied_to_clipboard: copied,
            width,
            height,
            received_at: protocol::now_ms(),
            preview_data_url,
        };
        {
            let mut state = self.state.lock().await;
            state.last_scan = Some(record);
            self.emit(&state);
        }

        if let Some((title, body)) = self
            .app
            .try_state::<crate::tray::TrayMenu>()
            .and_then(|tray| tray.scan_received_toast(&file_name, copied))
        {
            crate::win_toast::show_toast(&self.app, title, body);
        }
    }

    pub async fn recopy_last_scan(&self) -> CommandResult<()> {
        let path = {
            let state = self.state.lock().await;
            state
                .last_scan
                .as_ref()
                .map(|scan| PathBuf::from(&scan.path))
                .ok_or(CommandError::InvalidAction)?
        };
        tokio::task::spawn_blocking(move || scanner::copy_scan_file_to_clipboard(&path))
            .await
            .map_err(|_| CommandError::ClipboardUnavailable)?
            .map_err(|_| CommandError::ClipboardUnavailable)?;
        Ok(())
    }

    pub async fn open_scans_folder(&self, lan: &Lan) -> CommandResult<()> {
        let dir = lan.transfers.directory().await?.join("Scans");
        tokio::fs::create_dir_all(&dir)
            .await
            .map_err(|_| CommandError::TransferFailed)?;
        self.app
            .opener()
            .open_path(dir.to_string_lossy(), None::<&str>)
            .map_err(|_| CommandError::TransferFailed)
    }

    // --- Tool 2: Barcode / QR -> PC ---

    pub async fn request_barcode(&self, lan: &Lan) -> CommandResult<()> {
        let session = lan.feature_session(Feature::Input).await?;
        lan.send_feature(
            session,
            Message::BarcodeScanRequest(BarcodeScanRequest {
                request_id: Uuid::new_v4(),
            }),
        )
        .await
    }

    pub async fn set_barcode_preferences(
        &self,
        mode: BarcodeMode,
        press_enter: bool,
    ) -> CommandResult<()> {
        let prefs = BarcodePreferences { mode, press_enter };
        storage::write_json(&self.data_file("barcode_prefs.json")?, &prefs)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        let mut state = self.state.lock().await;
        state.barcode_prefs = prefs;
        self.emit(&state);
        Ok(())
    }

    pub async fn handle_barcode_result(&self, lan: &Lan, result: BarcodeScanResult) {
        let clean = result.value.replace('\r', "").trim().to_owned();
        if clean.is_empty()
            || clean.len() > MAX_BARCODE_LEN
            || clean.chars().any(|c| c.is_control() && c != '\n')
        {
            return;
        }
        let (mode, press_enter) = {
            let mut state = self.state.lock().await;
            state.barcode_history.push_front(BarcodeRecord {
                id: Uuid::new_v4(),
                value: clean.clone(),
                format: result.format,
                received_at: protocol::now_ms(),
            });
            state.barcode_history.truncate(MAX_BARCODE_HISTORY);
            self.emit(&state);
            (state.barcode_prefs.mode, state.barcode_prefs.press_enter)
        };

        if mode == BarcodeMode::AutoType && lan.controls.input_enabled().await {
            let mut text = clean;
            if press_enter {
                text.push('\n');
            }
            crate::input::type_text_chunked(text).await;
            return;
        }

        if let Some((title, body, copy_label)) = self
            .app
            .try_state::<crate::tray::TrayMenu>()
            .and_then(|tray| tray.barcode_toast(&clean))
        {
            if clean.len() <= 256 {
                crate::win_toast::show_copy_action_toast(&self.app, title, body, clean, copy_label);
            } else {
                crate::win_toast::show_toast(&self.app, title, body);
            }
        }
    }

    pub async fn copy_barcode(&self, id: Uuid) -> CommandResult<()> {
        let value = {
            let state = self.state.lock().await;
            state
                .barcode_history
                .iter()
                .find(|entry| entry.id == id)
                .map(|entry| entry.value.clone())
                .ok_or(CommandError::InvalidAction)?
        };
        tokio::task::spawn_blocking(move || write_clipboard_text(value))
            .await
            .map_err(|_| CommandError::ClipboardUnavailable)?
            .map_err(|_| CommandError::ClipboardUnavailable)
    }

    pub async fn clear_barcode_history(&self) {
        let mut state = self.state.lock().await;
        if !state.barcode_history.is_empty() {
            state.barcode_history.clear();
            self.emit(&state);
        }
    }

    // --- Tool 4: Teleprompter ---

    pub async fn save_and_send_teleprompter(
        &self,
        lan: &Lan,
        draft: TeleprompterDraft,
        send_to_phone: bool,
    ) -> CommandResult<()> {
        if draft.script.len() > MAX_SCRIPT_BYTES {
            return Err(CommandError::InvalidAction);
        }
        let clean = sanitize_teleprompter(draft);
        storage::write_json(&self.data_file("teleprompter.json")?, &clean)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        {
            let mut state = self.state.lock().await;
            state.teleprompter = clean.clone();
            self.emit(&state);
        }
        if send_to_phone {
            let session = lan.feature_session(Feature::Input).await?;
            lan.send_feature(
                session,
                Message::TeleprompterSync(TeleprompterSync {
                    title: clean.title,
                    script: clean.script,
                    font_size_sp: clean.font_size_sp,
                    auto_scroll_speed: clean.auto_scroll_speed,
                }),
            )
            .await?;
        }
        Ok(())
    }

    // --- Tool 5: Custom Keyboard Macros (Max 8, Strict Allowlist) ---

    pub async fn save_custom_macros(
        &self,
        lan: &Lan,
        macros: Vec<CustomMacro>,
    ) -> CommandResult<Vec<CustomMacro>> {
        let valid = custom_macros::validate_macro_list(macros)
            .map_err(|_| CommandError::InvalidAction)?;
        storage::write_json(&self.data_file("custom_macros.json")?, &valid)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        {
            let mut state = self.state.lock().await;
            state.custom_macros = valid.clone();
            self.emit(&state);
        }
        if let Ok(session) = lan.feature_session(Feature::Input).await {
            let _ = lan
                .send_feature(
                    session,
                    Message::CustomMacrosSync(CustomMacrosSync {
                        macros: valid.clone(),
                    }),
                )
                .await;
        }
        Ok(valid)
    }

    pub async fn sync_macros(&self, lan: &Lan, session: Uuid) {
        let macros = self.state.lock().await.custom_macros.clone();
        let _ = lan
            .send_feature(session, Message::CustomMacrosSync(CustomMacrosSync { macros }))
            .await;
    }

    pub async fn exec_custom_macro(&self, lan: &Lan, exec: CustomMacroExec) {
        if !lan.controls.input_enabled().await {
            return;
        }
        let vks = {
            let state = self.state.lock().await;
            state
                .custom_macros
                .iter()
                .find(|item| item.id == exec.id)
                .and_then(custom_macros::macro_vk_sequence)
        };
        if let Some(vks) = vks {
            crate::input::press_vk_combo(vks).await;
        }
    }
}

fn sanitize_teleprompter(draft: TeleprompterDraft) -> TeleprompterDraft {
    let title: String = draft
        .title
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_TITLE_CHARS)
        .collect();
    let script: String = draft
        .script
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .chars()
        .filter(|c| !c.is_control() || *c == '\n' || *c == '\t')
        .collect();
    let script = if script.len() > MAX_SCRIPT_BYTES {
        let mut end = MAX_SCRIPT_BYTES;
        while end > 0 && !script.is_char_boundary(end) {
            end -= 1;
        }
        script[..end].to_owned()
    } else {
        script
    };
    TeleprompterDraft {
        title,
        script,
        font_size_sp: draft.font_size_sp.clamp(18, 36),
        auto_scroll_speed: draft.auto_scroll_speed.clamp(1, 5),
    }
}
