use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Manager, State,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
};
use thiserror::Error;

use crate::MAIN_WINDOW;

const OPEN: &str = "open";
const EXIT: &str = "exit";

#[derive(Clone, Copy, Deserialize)]
pub enum Locale {
    #[serde(rename = "en")]
    English,
    #[serde(rename = "pt-BR")]
    Portuguese,
    #[serde(rename = "es")]
    Spanish,
}

#[derive(Deserialize)]
struct Translations {
    tray: TrayLabels,
}

#[derive(Deserialize)]
struct TrayLabels {
    open: String,
    exit: String,
    connected: String,
    disconnected: String,
}

impl Locale {
    fn labels(self) -> serde_json::Result<TrayLabels> {
        let catalog = match self {
            Self::English => include_str!("../../src/locales/en.json"),
            Self::Portuguese => include_str!("../../src/locales/pt-BR.json"),
            Self::Spanish => include_str!("../../src/locales/es.json"),
        };
        serde_json::from_str::<Translations>(catalog).map(|catalog| catalog.tray)
    }
}

#[derive(Debug, Error)]
pub enum TrayError {
    #[error("Tray icon asset is unavailable")]
    MissingIcon,
    #[error("Main window is unavailable")]
    MissingWindow,
    #[error(transparent)]
    Catalog(#[from] serde_json::Error),
    #[error(transparent)]
    Tauri(#[from] tauri::Error),
}

#[derive(Serialize)]
#[serde(tag = "code", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LocaleError {
    InvalidTrayCatalog,
    TrayMenuUpdateFailed,
}

pub struct TrayMenu {
    open: MenuItem<tauri::Wry>,
    exit: MenuItem<tauri::Wry>,
    status: MenuItem<tauri::Wry>,
    display: Mutex<(Locale, Option<String>)>,
}

impl TrayMenu {
    pub fn set_peer(&self, peer: Option<&str>) {
        let Ok(mut display) = self.display.lock() else {
            return;
        };
        if display.1.as_deref() == peer {
            return;
        }
        display.1 = peer.map(str::to_owned);
        let locale = display.0;
        drop(display);
        let _ = self.update_status(locale, peer);
    }

    fn update_status(&self, locale: Locale, peer: Option<&str>) -> Result<(), LocaleError> {
        let labels = locale
            .labels()
            .map_err(|_| LocaleError::InvalidTrayCatalog)?;
        let text = peer.map_or(labels.disconnected, |name| {
            labels.connected.replace("{{name}}", name)
        });
        self.status
            .set_text(text)
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)
    }
}

pub fn open_window(app: &AppHandle) -> Result<(), TrayError> {
    let window = app
        .get_webview_window(MAIN_WINDOW)
        .ok_or(TrayError::MissingWindow)?;
    window.show()?;
    window.unminimize()?;
    window.set_focus()?;
    Ok(())
}

pub fn install(app: &AppHandle) -> Result<TrayMenu, TrayError> {
    let labels = Locale::English.labels()?;
    let open = MenuItem::with_id(app, OPEN, labels.open, true, None::<&str>)?;
    let exit = MenuItem::with_id(app, EXIT, labels.exit, true, None::<&str>)?;
    let status = MenuItem::with_id(app, "lan-status", labels.disconnected, false, None::<&str>)?;
    let menu = Menu::with_items(app, &[&status, &open, &exit])?;
    let icon = app.default_window_icon().ok_or(TrayError::MissingIcon)?;

    TrayIconBuilder::with_id("vaultlan")
        .icon(icon.clone())
        .tooltip(&app.package_info().name)
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            OPEN => {
                if let Err(error) = open_window(app) {
                    eprintln!("{error}");
                }
            }
            EXIT => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(TrayMenu {
        open,
        exit,
        status,
        display: Mutex::new((Locale::English, None)),
    })
}

#[tauri::command]
pub fn set_tray_locale(locale: Locale, menu: State<'_, TrayMenu>) -> Result<(), LocaleError> {
    let labels = locale
        .labels()
        .map_err(|_| LocaleError::InvalidTrayCatalog)?;
    menu.open
        .set_text(labels.open)
        .and_then(|()| menu.exit.set_text(labels.exit))
        .map_err(|_| LocaleError::TrayMenuUpdateFailed)?;
    let peer = {
        let mut display = menu
            .display
            .lock()
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)?;
        display.0 = locale;
        display.1.clone()
    };
    menu.update_status(locale, peer.as_deref())
}
