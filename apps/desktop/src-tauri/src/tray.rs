use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};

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
const FOCUS: &str = "focus";
const CLIPBOARD: &str = "clipboard";
const RING: &str = "ring";
const PICK: &str = "pick-file";
const ARTICLE: &str = "blog-article";

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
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
#[serde(rename_all = "camelCase")]
struct TrayLabels {
    open: String,
    exit: String,
    connected: String,
    disconnected: String,
    pause: String,
    resume: String,
    send_clipboard: String,
    native_summary: String,
    two_fa_title: String,
    two_fa_body: String,
    two_fa_copy: String,
    ring: String,
    stop_ring: String,
    pick_file: String,
    lock_warning: String,
    blog_notice: String,
    #[serde(default)]
    file_received_title: String,
    #[serde(default)]
    file_received_body: String,
    #[serde(default)]
    sleep_timer_title: String,
    #[serde(default)]
    sleep_timer_warning: String,
    #[serde(default)]
    scan_clipboard_title: String,
    #[serde(default)]
    scan_clipboard_body: String,
    #[serde(default)]
    scan_file_body: String,
    #[serde(default)]
    barcode_title: String,
    #[serde(default)]
    barcode_copy: String,
}

impl Locale {
    pub fn language(self) -> &'static str {
        match self {
            Self::English => "en",
            Self::Portuguese => "pt",
            Self::Spanish => "es",
        }
    }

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
    focus: MenuItem<tauri::Wry>,
    clipboard: MenuItem<tauri::Wry>,
    ring: MenuItem<tauri::Wry>,
    pick: MenuItem<tauri::Wry>,
    article: MenuItem<tauri::Wry>,
    menu: Menu<tauri::Wry>,
    article_visible: AtomicBool,
    ringing: Mutex<bool>,
    display: Mutex<(Locale, Option<String>)>,
    exchange: Mutex<(bool, bool)>,
}

impl TrayMenu {
    pub fn locale(&self) -> Option<Locale> {
        self.display.lock().ok().map(|display| display.0)
    }

    pub fn blog_notice(&self) -> Option<String> {
        Some(self.locale()?.labels().ok()?.blog_notice)
    }

    pub fn set_article(&self, locale: Locale, title: Option<&str>) {
        if self.locale() != Some(locale) {
            return;
        }
        if let Some(title) = title {
            let mut label: String = title.chars().filter(|c| !c.is_control()).take(42).collect();
            if title.chars().count() > 42 {
                label.push('…');
            }
            let _ = self.article.set_text(label.replace('&', "&&"));
            if !self.article_visible.swap(true, Ordering::AcqRel)
                && self.menu.insert(&self.article, 6).is_err()
            {
                self.article_visible.store(false, Ordering::Release);
            }
        } else if self.article_visible.swap(false, Ordering::AcqRel)
            && self.menu.remove(&self.article).is_err()
        {
            self.article_visible.store(true, Ordering::Release);
        }
    }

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

    pub fn set_exchange(&self, connected: bool, paused: bool) {
        let Ok(mut current) = self.exchange.lock() else {
            return;
        };
        if *current == (connected, paused) {
            return;
        }
        *current = (connected, paused);
        drop(current);
        let _ = self.update_exchange();
    }

    fn update_exchange(&self) -> Result<(), LocaleError> {
        let locale = self
            .display
            .lock()
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)?
            .0;
        let labels = locale
            .labels()
            .map_err(|_| LocaleError::InvalidTrayCatalog)?;
        let (connected, paused) = *self
            .exchange
            .lock()
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)?;
        self.focus
            .set_text(if paused { labels.resume } else { labels.pause })
            .and_then(|()| self.clipboard.set_text(labels.send_clipboard))
            .and_then(|()| self.clipboard.set_enabled(connected))
            .and_then(|()| self.pick.set_enabled(connected))
            .and_then(|()| self.ring.set_enabled(connected))
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)
    }

    pub fn lock_warning(&self) -> Option<String> {
        Some(self.display.lock().ok()?.0.labels().ok()?.lock_warning)
    }

    pub fn set_ringing(&self, active: bool) {
        if let Ok(mut ringing) = self.ringing.lock()
            && *ringing != active
        {
            *ringing = active;
            drop(ringing);
            let _ = self.controls_labels();
        }
    }

    fn controls_labels(&self) -> Result<(), LocaleError> {
        let locale = self
            .display
            .lock()
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)?
            .0;
        let catalog = locale
            .labels()
            .map_err(|_| LocaleError::InvalidTrayCatalog)?;
        let ringing = *self
            .ringing
            .lock()
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)?;
        self.ring
            .set_text(if ringing {
                catalog.stop_ring
            } else {
                catalog.ring
            })
            .and_then(|()| self.pick.set_text(catalog.pick_file))
            .map_err(|_| LocaleError::TrayMenuUpdateFailed)
    }

    pub fn summary(&self, count: u32) -> Option<String> {
        let locale = self.display.lock().ok()?.0;
        Some(
            locale
                .labels()
                .ok()?
                .native_summary
                .replace("{{count}}", &count.to_string()),
        )
    }

    pub fn two_fa_toast(&self, sender: &str, code: &str) -> Option<(String, String, String)> {
        let locale = self.display.lock().ok()?.0;
        let labels = locale.labels().ok()?;
        Some((
            labels.two_fa_title.replace("{{sender}}", sender),
            labels.two_fa_body.replace("{{code}}", code),
            labels.two_fa_copy.replace("{{code}}", code),
        ))
    }

    pub fn file_received_toast(&self, name: &str) -> Option<(String, String)> {
        let locale = self.display.lock().ok()?.0;
        let labels = locale.labels().ok()?;
        if labels.file_received_title.is_empty() || labels.file_received_body.is_empty() {
            return None;
        }
        Some((
            labels.file_received_title,
            labels.file_received_body.replace("{{name}}", name),
        ))
    }

    pub fn sleep_timer_toast(&self) -> Option<(String, String)> {
        let locale = self.display.lock().ok()?.0;
        let labels = locale.labels().ok()?;
        if labels.sleep_timer_title.is_empty() || labels.sleep_timer_warning.is_empty() {
            return None;
        }
        Some((labels.sleep_timer_title, labels.sleep_timer_warning))
    }

    pub fn scan_received_toast(&self, name: &str, copied: bool) -> Option<(String, String)> {
        let locale = self.display.lock().ok()?.0;
        let labels = locale.labels().ok()?;
        if labels.scan_clipboard_title.is_empty() {
            return None;
        }
        let body = if copied {
            labels.scan_clipboard_body.replace("{{name}}", name)
        } else {
            labels.scan_file_body.replace("{{name}}", name)
        };
        if body.is_empty() {
            return None;
        }
        Some((labels.scan_clipboard_title, body))
    }

    pub fn barcode_toast(&self, value: &str) -> Option<(String, String, String)> {
        let locale = self.display.lock().ok()?.0;
        let labels = locale.labels().ok()?;
        if labels.barcode_title.is_empty() || labels.barcode_copy.is_empty() {
            return None;
        }
        let preview: String = value.chars().take(64).collect();
        Some((labels.barcode_title, preview, labels.barcode_copy))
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
    let focus = MenuItem::with_id(app, FOCUS, labels.pause, true, None::<&str>)?;
    let clipboard = MenuItem::with_id(app, CLIPBOARD, labels.send_clipboard, false, None::<&str>)?;
    let ring = MenuItem::with_id(app, RING, labels.ring, false, None::<&str>)?;
    let pick = MenuItem::with_id(app, PICK, labels.pick_file, false, None::<&str>)?;
    let article = MenuItem::with_id(app, ARTICLE, labels.blog_notice, true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[&status, &open, &focus, &clipboard, &pick, &ring, &exit],
    )?;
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
            FOCUS | CLIPBOARD => {
                if let Some(lan) = app.try_state::<Arc<crate::lan::server::Lan>>() {
                    let lan = lan.inner().clone();
                    let clipboard = event.id().as_ref() == CLIPBOARD;
                    tauri::async_runtime::spawn(async move {
                        if clipboard {
                            if lan.send_clipboard().await.is_err() {
                                let _ = open_window(&lan.app);
                            }
                        } else {
                            lan.exchange.toggle_focus().await;
                        }
                    });
                }
            }
            RING | PICK => {
                if let Some(lan) = app.try_state::<Arc<crate::lan::server::Lan>>() {
                    let lan = lan.inner().clone();
                    let ring = event.id().as_ref() == RING;
                    tauri::async_runtime::spawn(async move {
                        let result = if ring {
                            lan.controls.toggle_ring(&lan).await
                        } else {
                            crate::lan::commands::pick_file(&lan).await
                        };
                        if result.is_err() {
                            let _ = open_window(&lan.app);
                        }
                    });
                }
            }
            ARTICLE => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Some(locale) = app.try_state::<TrayMenu>().and_then(|menu| menu.locale())
                        && let Some(blog) = app.try_state::<crate::blog::Blog>()
                    {
                        let _ = blog.open_latest(locale).await;
                    }
                });
            }
            EXIT => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(TrayMenu {
        open,
        exit,
        status,
        focus,
        clipboard,
        ring,
        pick,
        article,
        menu,
        article_visible: AtomicBool::new(false),
        ringing: Mutex::default(),
        display: Mutex::new((Locale::English, None)),
        exchange: Mutex::default(),
    })
}

#[tauri::command]
pub async fn set_tray_locale(
    locale: Locale,
    menu: State<'_, TrayMenu>,
    blog: State<'_, crate::blog::Blog>,
) -> Result<(), LocaleError> {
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
    menu.update_status(locale, peer.as_deref())?;
    menu.update_exchange()?;
    menu.controls_labels()?;
    blog.sync_tray().await;
    Ok(())
}
