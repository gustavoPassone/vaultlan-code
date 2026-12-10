use std::{io, path::PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tokio::sync::Mutex;

use crate::{
    lan::{CommandError, CommandResult, storage},
    tray::Locale,
};

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    System,
    Dark,
    Light,
}

#[derive(Default, Deserialize, Serialize)]
pub struct ProductPreferences {
    locale: Option<Locale>,
    theme: Option<Theme>,
}

pub struct Preferences {
    file: PathBuf,
    lock: Mutex<()>,
}

impl Preferences {
    pub fn new(app: &AppHandle) -> tauri::Result<Self> {
        Ok(Self {
            file: app.path().app_data_dir()?.join("product_preferences.json"),
            lock: Mutex::new(()),
        })
    }

    async fn read(&self) -> CommandResult<ProductPreferences> {
        match tokio::fs::read(&self.file).await {
            Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| CommandError::StorageFailed),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                Ok(ProductPreferences::default())
            }
            Err(_) => Err(CommandError::StorageFailed),
        }
    }

    async fn write(&self, data: &ProductPreferences) -> CommandResult<()> {
        let directory = self.file.parent().ok_or(CommandError::StorageFailed)?;
        tokio::fs::create_dir_all(directory)
            .await
            .map_err(|_| CommandError::StorageFailed)?;
        storage::write_json(&self.file, data)
            .await
            .map_err(|_| CommandError::StorageFailed)
    }
}

#[tauri::command]
pub async fn product_preferences(
    prefs: State<'_, Preferences>,
) -> CommandResult<ProductPreferences> {
    let _lock = prefs.lock.lock().await;
    prefs.read().await
}

#[tauri::command]
pub async fn product_preferences_set(
    prefs: State<'_, Preferences>,
    locale: Option<Locale>,
    theme: Option<Theme>,
) -> CommandResult<()> {
    let _lock = prefs.lock.lock().await;
    let mut next = prefs.read().await?;
    if locale.is_some() {
        next.locale = locale;
    }
    if theme.is_some() {
        next.theme = theme;
    }
    prefs.write(&next).await
}
