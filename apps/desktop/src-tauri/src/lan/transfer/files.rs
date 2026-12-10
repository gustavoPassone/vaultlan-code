use std::{
    io,
    path::{Path, PathBuf},
};

use sha2::{Digest, Sha256};
use tokio::{fs::File, io::AsyncReadExt};
use tokio_util::sync::CancellationToken;

pub const CHUNK: u64 = 1024 * 1024;

pub fn name(input: &str) -> String {
    let leaf = input.rsplit(['/', '\\']).next().unwrap_or_default();
    let clean: String = leaf
        .chars()
        .filter(|c| {
            !c.is_control() && !matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*' | '/' | '\\')
        })
        .take(120)
        .collect();
    let clean = clean.trim_matches([' ', '.']);
    let clean = clean
        .split('.')
        .filter(|part| !part.is_empty())
        .collect::<Vec<_>>()
        .join(".");
    let stem = clean
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_ascii_uppercase();
    let reserved = matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || ["COM", "LPT"].iter().any(|prefix| {
        stem.strip_prefix(prefix).is_some_and(|n| {
            matches!(
                n,
                "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
            )
        })
    });
    if clean.is_empty() {
        return "file".into();
    }
    if reserved {
        return format!("_{clean}");
    }
    clean
}

pub fn collision(name: &str, index: u32) -> String {
    if index == 0 {
        return name.to_owned();
    }
    match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() => format!("{stem} ({index}).{ext}"),
        _ => format!("{name} ({index})"),
    }
}

pub fn next_range(offset: u64, total: u64) -> Option<(u64, u64)> {
    (offset < total && offset.is_multiple_of(CHUNK))
        .then(|| (offset, offset.saturating_add(CHUNK).min(total) - 1))
}

pub fn offset_valid(offset: u64, total: u64) -> bool {
    offset == total || next_range(offset, total).is_some()
}

pub fn disk_enough(free: u64, size: u64, stored: u64) -> bool {
    (u128::from(free) + u128::from(stored)) * 100 > u128::from(size) * 105
}

pub fn parse_range(header: &str, prefix: &str) -> Option<(u64, u64)> {
    let (start, end) = header.strip_prefix(prefix)?.split_once('-')?;
    if start.is_empty()
        || end.is_empty()
        || !start
            .bytes()
            .chain(end.bytes())
            .all(|byte| byte.is_ascii_digit())
    {
        return None;
    }
    Some((start.parse().ok()?, end.parse().ok()?))
}

pub async fn hash(path: &Path, cancel: &CancellationToken) -> io::Result<(u64, String)> {
    let mut file = File::open(path).await?;
    let mut hash = Sha256::new();
    let mut bytes = vec![0; 128 * 1024];
    let mut size = 0;
    loop {
        let count = tokio::select! {
            biased;
            _ = cancel.cancelled() => return Err(io::ErrorKind::Interrupted.into()),
            result = file.read(&mut bytes) => result?,
        };
        if count == 0 {
            break;
        }
        size += count as u64;
        hash.update(&bytes[..count]);
    }
    Ok((size, hex::encode(hash.finalize())))
}

#[cfg(windows)]
pub fn free(path: &Path) -> io::Result<u64> {
    use std::os::windows::ffi::OsStrExt;
    let directory: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let mut available = 0;
    // GetDiskFreeSpaceExW reads one NUL-terminated path and writes the available byte count.
    if unsafe {
        windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
            directory.as_ptr(),
            &mut available,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    } == 0
    {
        return Err(io::Error::last_os_error());
    }
    Ok(available)
}

#[cfg(not(windows))]
pub fn free(_path: &Path) -> io::Result<u64> {
    Err(io::ErrorKind::Unsupported.into())
}

pub async fn publish(part: &Path, directory: &Path, name: &str) -> io::Result<PathBuf> {
    for index in 0..1000 {
        let path = directory.join(collision(name, index));
        match move_without_replace(part, &path).await {
            Ok(()) => return Ok(path),
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

#[cfg(windows)]
async fn move_without_replace(source: &Path, destination: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    let source: Vec<u16> = source.as_os_str().encode_wide().chain([0]).collect();
    let destination: Vec<u16> = destination.as_os_str().encode_wide().chain([0]).collect();
    tokio::task::spawn_blocking(move || {
        // MoveFileW accepts NUL-terminated paths and fails when the destination exists.
        let moved = unsafe {
            windows_sys::Win32::Storage::FileSystem::MoveFileW(
                source.as_ptr(),
                destination.as_ptr(),
            )
        };
        if moved == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    })
    .await?
}

#[cfg(not(windows))]
async fn move_without_replace(source: &Path, destination: &Path) -> io::Result<()> {
    tokio::fs::hard_link(source, destination).await?;
    tokio::fs::remove_file(source).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::fs;

    #[tokio::test]
    async fn publish_preserves_existing_files() -> io::Result<()> {
        let root = std::env::temp_dir().join(format!("vaultlan-transfer-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&root).await?;
        let part = root.join("pending.part");
        let existing = root.join("report.txt");
        fs::write(&part, b"verified").await?;
        fs::write(&existing, b"original").await?;
        let destination = publish(&part, &root, "report.txt").await?;
        assert_eq!(destination, root.join("report (1).txt"));
        assert_eq!(fs::read(&existing).await?, b"original");
        assert_eq!(fs::read(&destination).await?, b"verified");
        assert!(!fs::try_exists(&part).await?);
        fs::remove_file(existing).await?;
        fs::remove_file(destination).await?;
        fs::remove_dir(root).await
    }

    #[test]
    fn names_are_local_and_unambiguous() {
        assert_eq!(name("../../evil.exe"), "evil.exe");
        assert_eq!(name("..\\..\\CON.txt"), "_CON.txt");
        assert_eq!(name("LPT². "), "_LPT²");
        assert_eq!(name("/.."), "file");
        assert_eq!(name("teste:\0.txt"), "teste.txt");
        assert_eq!(collision("arquivo.ext", 1), "arquivo (1).ext");
    }

    #[test]
    fn chunks_resume_on_committed_boundaries() {
        assert_eq!(next_range(CHUNK, CHUNK + 19), Some((CHUNK, CHUNK + 18)));
        assert_eq!(next_range(CHUNK + 1, CHUNK + 19), None);
        assert!(offset_valid(CHUNK + 19, CHUNK + 19));
        assert!(offset_valid(0, 0));
        assert!(!disk_enough(1050, 1000, 0));
        assert!(disk_enough(651, 1000, 400));
        assert_eq!(parse_range("bytes=0-23", "bytes="), Some((0, 23)));
        assert_eq!(parse_range("bytes=0-23,28-29", "bytes="), None);
    }
}
