use std::sync::Arc;

use tauri::State;
use uuid::Uuid;

use super::{
    CommandResult,
    exchange::{ClipboardHistoryItem, ExchangeView},
    protocol::{
        Action, CustomMacro, MediaAction, MediaState, PhoneCommand, PhoneState, ScanMode,
        SleepTimerMode,
    },
    server::{Lan, PairingPayload, Snapshot},
    storage::{Peer, Policy},
    tools::{BarcodeMode, TeleprompterDraft, ToolsView},
};
use crate::sleep_timer::SleepTimerView;

#[tauri::command]
pub async fn get_pairing_payload(lan: State<'_, Arc<Lan>>) -> CommandResult<PairingPayload> {
    lan.generate().await
}

#[tauri::command]
pub async fn confirm_pairing(
    lan: State<'_, Arc<Lan>>,
    session_id: Uuid,
    accept: bool,
) -> CommandResult<()> {
    lan.confirm(session_id, accept).await
}

#[tauri::command]
pub async fn get_connection_state(lan: State<'_, Arc<Lan>>) -> CommandResult<Snapshot> {
    Ok(lan.snapshot().await)
}

#[tauri::command]
pub async fn send_encrypted_ping(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.ping().await
}

#[tauri::command]
pub async fn list_trusted_devices(lan: State<'_, Arc<Lan>>) -> CommandResult<Vec<Peer>> {
    lan.peers().await
}

#[tauri::command]
pub async fn revoke_device(lan: State<'_, Arc<Lan>>, device_id: Uuid) -> CommandResult<()> {
    lan.revoke(device_id).await
}

#[tauri::command]
pub async fn disconnect_current(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.disconnect().await
}

#[tauri::command]
pub async fn get_session_policy(lan: State<'_, Arc<Lan>>) -> CommandResult<Policy> {
    lan.policy().await
}

#[tauri::command]
pub async fn set_session_policy(lan: State<'_, Arc<Lan>>, policy: Policy) -> CommandResult<()> {
    lan.set_policy(policy).await
}

#[tauri::command]
pub async fn get_exchange_state(lan: State<'_, Arc<Lan>>) -> CommandResult<ExchangeView> {
    Ok(lan.exchange.view().await)
}

#[tauri::command]
pub async fn set_clipboard_auto(lan: State<'_, Arc<Lan>>, enabled: bool) -> CommandResult<()> {
    lan.exchange.set_clipboard_auto(enabled).await
}

#[tauri::command]
pub async fn send_clipboard(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.send_clipboard().await
}

#[tauri::command]
pub async fn send_link(lan: State<'_, Arc<Lan>>, url: String) -> CommandResult<()> {
    lan.send_link(url).await
}

#[tauri::command]
pub async fn clear_notification_history(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.exchange.clear_history().await;
    Ok(())
}

#[tauri::command]
pub async fn set_notification_focus(lan: State<'_, Arc<Lan>>, paused: bool) -> CommandResult<()> {
    lan.exchange.focus(paused).await;
    Ok(())
}

#[tauri::command]
pub async fn set_app_muted(
    lan: State<'_, Arc<Lan>>,
    package: String,
    muted: bool,
) -> CommandResult<()> {
    lan.exchange.mute(&lan, package, muted).await
}

#[tauri::command]
pub async fn act_on_notification(
    lan: State<'_, Arc<Lan>>,
    id: String,
    action: Action,
    reply: Option<String>,
) -> CommandResult<()> {
    lan.exchange.action(&lan, id, action, reply).await
}

#[tauri::command]
pub async fn open_notification_url(lan: State<'_, Arc<Lan>>, url: String) -> CommandResult<()> {
    lan.exchange.open_notification_url(url)
}

#[tauri::command]
pub async fn copy_two_fa_code(lan: State<'_, Arc<Lan>>, code: String) -> CommandResult<()> {
    lan.exchange.copy_two_fa(code).await
}

#[tauri::command]
pub async fn dismiss_two_fa_code(lan: State<'_, Arc<Lan>>, id: Uuid) -> CommandResult<()> {
    lan.exchange.dismiss_two_fa(id).await;
    Ok(())
}

#[tauri::command]
pub async fn transfer_list(
    lan: State<'_, Arc<Lan>>,
) -> CommandResult<Vec<super::transfer::TransferView>> {
    Ok(lan.transfers.list().await)
}

#[tauri::command]
pub async fn transfer_pick(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    pick_file(&lan).await
}

pub async fn pick_file(lan: &Lan) -> CommandResult<()> {
    use tauri_plugin_dialog::DialogExt;
    let app = lan.app.clone();
    let picked = tokio::task::spawn_blocking(move || app.dialog().file().blocking_pick_file())
        .await
        .map_err(|_| super::CommandError::TransferFailed)?;
    if let Some(file) = picked {
        let path = file
            .into_path()
            .map_err(|_| super::CommandError::TransferFailed)?;
        lan.transfers.send(lan, path).await?;
    }
    Ok(())
}

#[tauri::command]
pub async fn transfer_send(
    lan: State<'_, Arc<Lan>>,
    path: std::path::PathBuf,
) -> CommandResult<()> {
    lan.transfers.send(&lan, path).await
}

#[tauri::command]
pub async fn transfer_cancel(lan: State<'_, Arc<Lan>>, id: Uuid) -> CommandResult<()> {
    lan.transfers.cancel(&lan, id).await
}

#[tauri::command]
pub async fn transfer_clear_finished(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.transfers.clear_finished().await;
    Ok(())
}

#[tauri::command]
pub async fn transfer_folder(lan: State<'_, Arc<Lan>>) -> CommandResult<std::path::PathBuf> {
    lan.transfers.directory().await
}

#[tauri::command]
pub async fn transfer_choose_folder(lan: State<'_, Arc<Lan>>) -> CommandResult<std::path::PathBuf> {
    use tauri_plugin_dialog::DialogExt;
    let app = lan.app.clone();
    let picked = tokio::task::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
        .await
        .map_err(|_| super::CommandError::TransferFailed)?;
    if let Some(folder) = picked {
        lan.transfers
            .set_directory(
                folder
                    .into_path()
                    .map_err(|_| super::CommandError::TransferFailed)?,
            )
            .await?;
    }
    lan.transfers.directory().await
}

#[tauri::command]
pub async fn transfer_open_folder(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    use tauri_plugin_opener::OpenerExt;
    let directory = lan.transfers.directory().await?;
    tokio::fs::create_dir_all(&directory)
        .await
        .map_err(|_| super::CommandError::TransferFailed)?;
    lan.app
        .opener()
        .open_path(directory.to_string_lossy(), None::<&str>)
        .map_err(|_| super::CommandError::TransferFailed)
}

#[tauri::command]
pub async fn transfer_reveal(lan: State<'_, Arc<Lan>>, id: Uuid) -> CommandResult<()> {
    use tauri_plugin_opener::OpenerExt;
    let file = lan.transfers.published_path(id).await?;
    lan.app
        .opener()
        .reveal_item_in_dir(file)
        .map_err(|_| super::CommandError::TransferFailed)
}

#[tauri::command]
pub async fn controls_state(
    lan: State<'_, Arc<Lan>>,
) -> CommandResult<super::controls::ControlsView> {
    Ok(lan.controls.view().await)
}

#[tauri::command]
pub async fn auto_lock_preferences(
    lan: State<'_, Arc<Lan>>,
    enabled: bool,
    grace: u64,
) -> CommandResult<()> {
    lan.controls.settings(enabled, grace).await
}

#[tauri::command]
pub async fn remote_input_permission(lan: State<'_, Arc<Lan>>, enabled: bool) -> CommandResult<()> {
    lan.controls.input_permission(&lan, enabled).await
}

#[tauri::command]
pub async fn toggle_phone_ring(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.controls.toggle_ring(&lan).await
}

#[tauri::command]
pub async fn get_android_media_state(lan: State<'_, Arc<Lan>>) -> CommandResult<Option<MediaState>> {
    Ok(lan.controls.android_media().await)
}

#[tauri::command]
pub async fn send_android_media_command(
    lan: State<'_, Arc<Lan>>,
    action: MediaAction,
) -> CommandResult<()> {
    lan.controls.send_android_media(&lan, action).await
}

#[tauri::command]
pub async fn get_phone_state(lan: State<'_, Arc<Lan>>) -> CommandResult<Option<PhoneState>> {
    Ok(lan.controls.phone_state().await)
}

#[tauri::command]
pub async fn send_phone_command(
    lan: State<'_, Arc<Lan>>,
    command: PhoneCommand,
) -> CommandResult<()> {
    lan.controls.send_phone_command(&lan, command).await
}

#[tauri::command]
pub async fn get_sleep_timer_state(lan: State<'_, Arc<Lan>>) -> CommandResult<SleepTimerView> {
    Ok(lan.controls.sleep_timer_view().await)
}

#[tauri::command]
pub async fn set_sleep_timer(
    lan: State<'_, Arc<Lan>>,
    minutes: u16,
    mode: SleepTimerMode,
) -> CommandResult<()> {
    lan.controls.set_sleep_timer(minutes, mode).await
}

#[tauri::command]
pub async fn cancel_sleep_timer(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.controls.cancel_sleep_timer().await;
    Ok(())
}

#[tauri::command]
pub async fn get_clipboard_history(
    lan: State<'_, Arc<Lan>>,
) -> CommandResult<Vec<ClipboardHistoryItem>> {
    Ok(lan.exchange.clipboard_history().await)
}

#[tauri::command]
pub async fn copy_clipboard_history_item(
    lan: State<'_, Arc<Lan>>,
    id: String,
) -> CommandResult<()> {
    lan.exchange.copy_history_item(id).await
}

#[tauri::command]
pub async fn clear_clipboard_history(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.exchange.clear_clipboard_history().await;
    Ok(())
}

#[tauri::command]
pub async fn get_tools_state(lan: State<'_, Arc<Lan>>) -> CommandResult<ToolsView> {
    Ok(lan.tools.view().await)
}

#[tauri::command]
pub async fn request_phone_scan(
    lan: State<'_, Arc<Lan>>,
    mode: ScanMode,
    copy_to_clipboard: bool,
) -> CommandResult<()> {
    lan.tools.request_scan(&lan, mode, copy_to_clipboard).await
}

#[tauri::command]
pub async fn recopy_last_scan(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.tools.recopy_last_scan().await
}

#[tauri::command]
pub async fn open_scans_folder(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.tools.open_scans_folder(&lan).await
}

#[tauri::command]
pub async fn request_phone_barcode(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.tools.request_barcode(&lan).await
}

#[tauri::command]
pub async fn set_barcode_preferences(
    lan: State<'_, Arc<Lan>>,
    mode: BarcodeMode,
    press_enter: bool,
) -> CommandResult<()> {
    lan.tools.set_barcode_preferences(mode, press_enter).await
}

#[tauri::command]
pub async fn copy_barcode_entry(lan: State<'_, Arc<Lan>>, id: Uuid) -> CommandResult<()> {
    lan.tools.copy_barcode(id).await
}

#[tauri::command]
pub async fn clear_barcode_history(lan: State<'_, Arc<Lan>>) -> CommandResult<()> {
    lan.tools.clear_barcode_history().await;
    Ok(())
}

#[tauri::command]
pub async fn save_teleprompter_script(
    lan: State<'_, Arc<Lan>>,
    draft: TeleprompterDraft,
    send_to_phone: bool,
) -> CommandResult<()> {
    lan.tools
        .save_and_send_teleprompter(&lan, draft, send_to_phone)
        .await
}

#[tauri::command]
pub async fn save_custom_macros(
    lan: State<'_, Arc<Lan>>,
    macros: Vec<CustomMacro>,
) -> CommandResult<Vec<CustomMacro>> {
    lan.tools.save_custom_macros(&lan, macros).await
}
