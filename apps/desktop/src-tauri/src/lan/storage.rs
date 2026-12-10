use std::{
    io,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use thiserror::Error;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use super::crypto::Identity;

#[derive(Debug, Error)]
pub enum Failure {
    #[error(transparent)]
    Credential(#[from] keyring::Error),
    #[error(transparent)]
    Certificate(#[from] rcgen::Error),
    #[error(transparent)]
    Calendar(#[from] time::error::ComponentRange),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    File(#[from] io::Error),
    #[error(transparent)]
    Worker(#[from] tokio::task::JoinError),
}

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Serialize)]
pub enum Policy {
    #[serde(rename = "7d")]
    Week,
    #[default]
    #[serde(rename = "30d")]
    Month,
    #[serde(rename = "always_ask_on_reboot")]
    AlwaysAskOnReboot,
}

impl Policy {
    pub fn expired(self, now: u64, last_seen: u64) -> bool {
        let days = match self {
            Self::Week => 7,
            Self::Month => 30,
            Self::AlwaysAskOnReboot => return false,
        };
        now.saturating_sub(last_seen) >= days * 86_400_000
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Peer {
    pub device_id: Uuid,
    pub device_name: String,
    pub cert_fingerprint_sha256: String,
    pub paired_at: u64,
    pub last_seen_at: u64,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Trust {
    pub policy: Policy,
    pub devices: Vec<Peer>,
}

pub async fn load_identity(directory: PathBuf) -> Result<Identity, Failure> {
    tokio::task::spawn_blocking(move || {
        let stored = (|| {
            let entry = keyring::Entry::new("com.vaultlan.desktop", "lan-identity")?;
            match entry.get_secret() {
                Ok(secret) => Ok(serde_json::from_slice(&secret)?),
                Err(keyring::Error::NoEntry) => {
                    let identity = Identity::generate()?;
                    entry.set_secret(&serde_json::to_vec(&identity)?)?;
                    Ok(identity)
                }
                Err(error) => Err(Failure::from(error)),
            }
        })();
        #[cfg(all(windows, test))]
        if matches!(stored, Err(Failure::Credential(_))) {
            eprintln!(r#"{{"level":"warn","event":"lan_identity_test_dpapi_fallback"}}"#);
            return dpapi_test_identity(&directory);
        }
        let _ = directory;
        stored
    })
    .await?
}

pub async fn read_trust(path: &Path) -> Result<Trust, Failure> {
    match tokio::fs::read(path).await {
        Ok(data) => Ok(serde_json::from_slice(&data)?),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Trust::default()),
        Err(error) => Err(error.into()),
    }
}

pub async fn write_trust(path: &Path, data: &Trust) -> Result<(), Failure> {
    write_json(path, data).await
}

pub async fn write_json(path: &Path, data: &impl Serialize) -> Result<(), Failure> {
    let temporary = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let bytes = serde_json::to_vec_pretty(data)?;
    let result = async {
        let mut file = tokio::fs::File::options()
            .create_new(true)
            .write(true)
            .open(&temporary)
            .await?;
        file.write_all(&bytes).await?;
        file.sync_all().await?;
        drop(file);
        tokio::fs::rename(&temporary, path).await
    }
    .await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(&temporary).await;
    }
    Ok(result?)
}

#[cfg(all(windows, test))]
fn dpapi_test_identity(directory: &Path) -> Result<Identity, Failure> {
    use std::{fs, ptr, slice};
    use windows_sys::Win32::{
        Foundation::LocalFree,
        Security::Cryptography::{
            CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
        },
    };

    fn transform(input: &mut [u8], encrypt: bool) -> io::Result<Vec<u8>> {
        let initial = CRYPT_INTEGER_BLOB {
            cbData: u32::try_from(input.len()).map_err(io::Error::other)?,
            pbData: input.as_mut_ptr(),
        };
        let mut output = CRYPT_INTEGER_BLOB {
            cbData: 0,
            pbData: ptr::null_mut(),
        };
        // DPAPI allocates its output with LocalAlloc on success.
        unsafe {
            let result = if encrypt {
                CryptProtectData(
                    &initial,
                    ptr::null(),
                    ptr::null(),
                    ptr::null(),
                    ptr::null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            } else {
                CryptUnprotectData(
                    &initial,
                    ptr::null_mut(),
                    ptr::null(),
                    ptr::null(),
                    ptr::null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            };
            if result == 0 {
                return Err(io::Error::last_os_error());
            }
            let data = slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
            LocalFree(output.pbData.cast());
            Ok(data)
        }
    }

    let path = directory.join("test_identity.dpapi");
    match fs::read(&path) {
        Ok(mut data) => Ok(serde_json::from_slice(&transform(&mut data, false)?)?),
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            let identity = Identity::generate()?;
            let sealed = transform(&mut serde_json::to_vec(&identity)?, true)?;
            fs::write(path, sealed)?;
            Ok(identity)
        }
        Err(error) => Err(error.into()),
    }
}
