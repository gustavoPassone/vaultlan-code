pub mod commands;
pub mod controls;
pub mod crypto;
pub mod discovery;
pub mod exchange;
pub mod protocol;
#[cfg(windows)]
pub mod resume;
pub mod server;
pub(crate) mod storage;
pub mod tools;
pub mod transfer;

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(tag = "code", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CommandError {
    Starting,
    Unavailable,
    NoLan,
    Busy,
    NotConnected,
    SessionEnded,
    StorageFailed,
    FeatureUnavailable,
    InvalidLink,
    ClipboardUnavailable,
    InvalidAction,
    TransferFailed,
}

pub type CommandResult<T> = Result<T, CommandError>;
