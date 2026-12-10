use std::sync::Arc;

use tauri::State;
use uuid::Uuid;

use super::{
    CommandResult,
    exchange::ExchangeView,
    protocol::Action,
    server::{Lan, PairingPayload, Snapshot},
    storage::{Peer, Policy},
};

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
    lan.exchange.mute(package, muted).await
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
