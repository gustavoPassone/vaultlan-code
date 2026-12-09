#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod tray;

use std::process::ExitCode;

use tauri::{Manager, WindowEvent};

const MAIN_WINDOW: &str = "main";

fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Err(error) = tray::open_window(app) {
                eprintln!("{error}");
            }
        }))
        .invoke_handler(tauri::generate_handler![tray::set_tray_locale])
        .setup(|app| {
            app.manage(tray::install(app.handle())?);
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
