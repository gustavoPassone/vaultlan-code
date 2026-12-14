#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod blog;
mod context;
mod custom_macros;
mod input;
mod lan;
mod media;
mod preferences;
mod scanner;
mod sleep_timer;
mod sys_stats;
mod tray;
mod win_toast;

use std::{process::ExitCode, sync::Arc};

use lan::commands;

use tauri::{Manager, WindowEvent};

const MAIN_WINDOW: &str = "main";

fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Err(error) = tray::open_window(app) {
                eprintln!("{error}");
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            tray::set_tray_locale,
            blog::blog_state,
            blog::blog_refresh,
            blog::blog_read,
            blog::blog_notify,
            blog::open_site,
            blog::autostart_status,
            blog::autostart_set,
            preferences::product_preferences,
            preferences::product_preferences_set,
            commands::get_pairing_payload,
            commands::confirm_pairing,
            commands::get_connection_state,
            commands::send_encrypted_ping,
            commands::list_trusted_devices,
            commands::revoke_device,
            commands::disconnect_current,
            commands::get_session_policy,
            commands::set_session_policy,
            commands::get_exchange_state,
            commands::set_clipboard_auto,
            commands::send_clipboard,
            commands::send_link,
            commands::set_notification_focus,
            commands::clear_notification_history,
            commands::set_app_muted,
            commands::act_on_notification,
            commands::open_notification_url,
            commands::copy_two_fa_code,
            commands::dismiss_two_fa_code,
            commands::transfer_list,
            commands::transfer_pick,
            commands::transfer_send,
            commands::transfer_cancel,
            commands::transfer_clear_finished,
            commands::transfer_folder,
            commands::transfer_choose_folder,
            commands::transfer_open_folder,
            commands::transfer_reveal,
            commands::controls_state,
            commands::auto_lock_preferences,
            commands::remote_input_permission,
            commands::toggle_phone_ring,
            commands::get_android_media_state,
            commands::send_android_media_command,
            commands::get_phone_state,
            commands::send_phone_command,
            commands::get_sleep_timer_state,
            commands::set_sleep_timer,
            commands::cancel_sleep_timer,
            commands::get_clipboard_history,
            commands::copy_clipboard_history_item,
            commands::clear_clipboard_history,
            commands::get_tools_state,
            commands::request_phone_scan,
            commands::recopy_last_scan,
            commands::open_scans_folder,
            commands::request_phone_barcode,
            commands::set_barcode_preferences,
            commands::copy_barcode_entry,
            commands::clear_barcode_history,
            commands::save_teleprompter_script,
            commands::save_custom_macros,
        ])
        .setup(|app| {
            win_toast::initialize(app.handle());
            app.manage(tray::install(app.handle())?);
            app.manage(blog::Blog::new(app.handle())?);
            app.manage(preferences::Preferences::new(app.handle())?);
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                handle.state::<blog::Blog>().sync_tray().await;
            });
            let resume_signal = Arc::new(tokio::sync::Notify::new());
            #[cfg(windows)]
            lan::resume::install(app.handle(), resume_signal.clone());
            let lan = Arc::new(lan::server::Lan::new(app.handle().clone(), resume_signal));
            app.manage(lan.clone());
            tauri::async_runtime::spawn(lan.clone().watch_exchange());
            tauri::async_runtime::spawn(lan::controls::monitor_media(lan.clone()));
            tauri::async_runtime::spawn(lan::controls::monitor_context(lan.clone()));
            let cleanup = lan.clone();
            tauri::async_runtime::spawn(async move {
                let mut interval = tokio::time::interval(std::time::Duration::from_secs(5));
                loop {
                    interval.tick().await;
                    cleanup.transfers.reap().await;
                }
            });
            tauri::async_runtime::spawn(lan.run());
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == MAIN_WINDOW
                && let WindowEvent::CloseRequested { api, .. } = event
            {
                match window.hide() {
                    Ok(()) => api.prevent_close(),
                    Err(error) => eprintln!("{error}"),
                }
            }
        })
        .run(tauri::generate_context!())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
