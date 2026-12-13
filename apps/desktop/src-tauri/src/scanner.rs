use std::{
    borrow::Cow,
    io::Cursor,
    path::Path,
};

use base64::{Engine, engine::general_purpose::STANDARD};
use image::{ImageFormat, ImageReader, Limits, imageops::FilterType};
use thiserror::Error;

pub const MAX_SCAN_BYTES: usize = 15 * 1024 * 1024;
pub const MAX_SCAN_DIMENSION: u32 = 4096;
pub const MAX_SCAN_PIXELS: u64 = 16_777_216;
const MAX_DECODE_ALLOC: u64 = 96 * 1024 * 1024;
const PREVIEW_MAX_EDGE: u32 = 760;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum ScanError {
    #[error("Scan image exceeds maximum allowed byte size")]
    FileTooLarge,
    #[error("Scan image is empty")]
    Empty,
    #[error("Scan image dimensions exceed maximum safe bounds")]
    DimensionsTooLarge,
    #[error("Unsupported or corrupt scan image format")]
    InvalidImage,
    #[error("Failed to read scan image from disk")]
    Io,
    #[error("Failed to write scan image to clipboard")]
    ClipboardFailed,
}

pub struct DecodedScan {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// Validates file byte size, format, and header dimensions BEFORE pixel allocation (anti-Image-Bomb),
/// then decodes safely into RGBA8 pixels with strict `image::Limits`.
pub fn validate_and_decode_rgba(bytes: &[u8]) -> Result<DecodedScan, ScanError> {
    if bytes.is_empty() {
        return Err(ScanError::Empty);
    }
    if bytes.len() > MAX_SCAN_BYTES {
        return Err(ScanError::FileTooLarge);
    }

    let reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| ScanError::InvalidImage)?;
    let format = reader.format().ok_or(ScanError::InvalidImage)?;
    if !matches!(format, ImageFormat::Png | ImageFormat::Jpeg | ImageFormat::WebP) {
        return Err(ScanError::InvalidImage);
    }

    // Step 1: Probe dimensions from header BEFORE allocating pixel buffers.
    let (width, height) = reader
        .into_dimensions()
        .map_err(|_| ScanError::InvalidImage)?;
    if width == 0
        || height == 0
        || width > MAX_SCAN_DIMENSION
        || height > MAX_SCAN_DIMENSION
        || u64::from(width).saturating_mul(u64::from(height)) > MAX_SCAN_PIXELS
    {
        return Err(ScanError::DimensionsTooLarge);
    }

    // Step 2: Decode with strict hard memory/dimension limits.
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SCAN_DIMENSION);
    limits.max_image_height = Some(MAX_SCAN_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC);

    let mut decoder = ImageReader::with_format(Cursor::new(bytes), format);
    decoder.limits(limits);
    let dynamic = decoder.decode().map_err(|_| ScanError::InvalidImage)?;
    if dynamic.width() > MAX_SCAN_DIMENSION || dynamic.height() > MAX_SCAN_DIMENSION {
        return Err(ScanError::DimensionsTooLarge);
    }
    let rgba_img = dynamic.to_rgba8();
    let (w, h) = rgba_img.dimensions();
    Ok(DecodedScan {
        width: w,
        height: h,
        rgba: rgba_img.into_raw(),
    })
}

pub fn build_preview_data_url(decoded: &DecodedScan) -> Option<String> {
    let img = image::RgbaImage::from_raw(decoded.width, decoded.height, decoded.rgba.clone())?;
    let dynamic = image::DynamicImage::ImageRgba8(img);
    let thumb = if decoded.width > PREVIEW_MAX_EDGE || decoded.height > PREVIEW_MAX_EDGE {
        dynamic.resize(PREVIEW_MAX_EDGE, PREVIEW_MAX_EDGE, FilterType::Triangle)
    } else {
        dynamic
    };
    let mut out = Cursor::new(Vec::new());
    thumb.to_rgb8().write_to(&mut out, ImageFormat::Jpeg).ok()?;
    let encoded = STANDARD.encode(out.into_inner());
    Some(format!("data:image/jpeg;base64,{encoded}"))
}

pub fn write_rgba_to_clipboard(decoded: &DecodedScan) -> Result<(), ScanError> {
    let mut clipboard = arboard::Clipboard::new().map_err(|_| ScanError::ClipboardFailed)?;
    let data = arboard::ImageData {
        width: decoded.width as usize,
        height: decoded.height as usize,
        bytes: Cow::Borrowed(&decoded.rgba),
    };
    clipboard
        .set_image(data)
        .map_err(|_| ScanError::ClipboardFailed)
}

pub fn load_and_process_scan(
    path: &Path,
    copy_to_clipboard: bool,
) -> Result<(u32, u32, Option<String>, bool), ScanError> {
    let meta = std::fs::metadata(path).map_err(|_| ScanError::Io)?;
    if meta.len() == 0 {
        return Err(ScanError::Empty);
    }
    if meta.len() > MAX_SCAN_BYTES as u64 {
        return Err(ScanError::FileTooLarge);
    }
    let bytes = std::fs::read(path).map_err(|_| ScanError::Io)?;
    let decoded = validate_and_decode_rgba(&bytes)?;
    let copied = if copy_to_clipboard {
        write_rgba_to_clipboard(&decoded).is_ok()
    } else {
        false
    };
    let preview = build_preview_data_url(&decoded);
    Ok((decoded.width, decoded.height, preview, copied))
}

pub fn copy_scan_file_to_clipboard(path: &Path) -> Result<(u32, u32), ScanError> {
    let meta = std::fs::metadata(path).map_err(|_| ScanError::Io)?;
    if meta.len() == 0 {
        return Err(ScanError::Empty);
    }
    if meta.len() > MAX_SCAN_BYTES as u64 {
        return Err(ScanError::FileTooLarge);
    }
    let bytes = std::fs::read(path).map_err(|_| ScanError::Io)?;
    let decoded = validate_and_decode_rgba(&bytes)?;
    write_rgba_to_clipboard(&decoded)?;
    Ok((decoded.width, decoded.height))
}

/// Builds a collision-safe scan filename `scan-YYYYMMDD-HHMMSS.<ext>` with allowlisted image extension.
pub fn scan_file_name(original: &str) -> String {
    let ext = original
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .filter(|e| matches!(e.as_str(), "jpg" | "jpeg" | "png" | "webp"))
        .unwrap_or_else(|| "jpg".to_owned());
    let (year, month, day, hour, minute, second) = local_timestamp_parts();
    format!("scan-{year:04}{month:02}{day:02}-{hour:02}{minute:02}{second:02}.{ext}")
}

#[cfg(windows)]
fn local_timestamp_parts() -> (u16, u16, u16, u16, u16, u16) {
    use windows_sys::Win32::{
        Foundation::SYSTEMTIME,
        System::SystemInformation::GetLocalTime,
    };
    let mut st = SYSTEMTIME {
        wYear: 2026,
        wMonth: 1,
        wDayOfWeek: 0,
        wDay: 1,
        wHour: 0,
        wMinute: 0,
        wSecond: 0,
        wMilliseconds: 0,
    };
    unsafe {
        GetLocalTime(&mut st);
    }
    (st.wYear, st.wMonth, st.wDay, st.wHour, st.wMinute, st.wSecond)
}

#[cfg(not(windows))]
fn local_timestamp_parts() -> (u16, u16, u16, u16, u16, u16) {
    let now = time::OffsetDateTime::now_utc();
    (
        u16::try_from(now.year()).unwrap_or(2026),
        u16::from(u8::from(now.month())),
        u16::from(now.day()),
        u16::from(now.hour()),
        u16::from(now.minute()),
        u16::from(now.second()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn minimal_png(width: u32, height: u32) -> Vec<u8> {
        let img = image::RgbaImage::from_pixel(width, height, image::Rgba([249, 115, 22, 255]));
        let mut out = Cursor::new(Vec::new());
        img.write_to(&mut out, ImageFormat::Png)
            .expect("encode test png");
        out.into_inner()
    }

    fn png_crc32(data: &[u8]) -> u32 {
        let mut crc: u32 = 0xFFFF_FFFF;
        for &byte in data {
            crc ^= u32::from(byte);
            for _ in 0..8 {
                crc = if (crc & 1) != 0 {
                    (crc >> 1) ^ 0xEDB8_8320
                } else {
                    crc >> 1
                };
            }
        }
        !crc
    }

    /// Patches a real tiny PNG's IHDR width/height + CRC32 to claim oversized dimensions
    /// (e.g. 5000x5000) while keeping the file under 100 bytes — classic Image Bomb test.
    fn crafted_png_bomb_header(width: u32, height: u32) -> Vec<u8> {
        let mut buf = minimal_png(1, 1);
        buf[16..20].copy_from_slice(&width.to_be_bytes());
        buf[20..24].copy_from_slice(&height.to_be_bytes());
        let crc = png_crc32(&buf[12..29]);
        buf[29..33].copy_from_slice(&crc.to_be_bytes());
        buf
    }

    #[test]
    fn accepts_valid_png_and_builds_preview() {
        let bytes = minimal_png(32, 24);
        let decoded = validate_and_decode_rgba(&bytes).expect("valid png");
        assert_eq!(decoded.width, 32);
        assert_eq!(decoded.height, 24);
        assert_eq!(decoded.rgba.len(), 32 * 24 * 4);
        let preview = build_preview_data_url(&decoded).expect("preview generated");
        assert!(preview.starts_with("data:image/jpeg;base64,"));
    }

    #[test]
    fn rejects_image_bomb_dimensions_before_allocating() {
        let bomb = crafted_png_bomb_header(5000, 5000);
        assert_eq!(
            validate_and_decode_rgba(&bomb).err(),
            Some(ScanError::DimensionsTooLarge)
        );
        let wide_bomb = crafted_png_bomb_header(4097, 100);
        assert_eq!(
            validate_and_decode_rgba(&wide_bomb).err(),
            Some(ScanError::DimensionsTooLarge)
        );
    }

    #[test]
    fn rejects_oversized_payload_empty_and_corrupt_bytes() {
        assert_eq!(validate_and_decode_rgba(&[]).err(), Some(ScanError::Empty));
        let oversized = vec![0u8; MAX_SCAN_BYTES + 1];
        assert_eq!(
            validate_and_decode_rgba(&oversized).err(),
            Some(ScanError::FileTooLarge)
        );
        assert_eq!(
            validate_and_decode_rgba(b"not an image at all").err(),
            Some(ScanError::InvalidImage)
        );
    }

    #[test]
    fn scan_file_name_sanitizes_extension() {
        assert!(scan_file_name("photo.PNG").ends_with(".png"));
        assert!(scan_file_name("doc.jpeg").ends_with(".jpeg"));
        assert!(scan_file_name("evil.exe").ends_with(".jpg"));
        assert!(scan_file_name("scan-test").starts_with("scan-"));
    }
}
