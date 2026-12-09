pub mod commands;
pub mod crypto;
pub mod discovery;
pub mod protocol;
#[cfg(windows)]
pub mod resume;
pub mod server;
mod storage;

use serde::Serialize;

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(tag = "code", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CommandError {
    Starting,
    Unavailable,
    NoLan,
    Busy,
    NotConnected,
    SessionEnded,
    StorageFailed,
}

pub type CommandResult<T> = Result<T, CommandError>;
