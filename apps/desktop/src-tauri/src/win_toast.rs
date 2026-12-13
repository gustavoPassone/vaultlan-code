use tauri::{AppHandle, Manager};

pub const AUMID: &str = "com.vaultlan.desktop";
const DISPLAY_NAME: &str = "VaultLAN";
const ICON_BG_COLOR: &str = "FF15171C";
const ICON_BYTES: &[u8] = include_bytes!("../icons/icon.png");

/// Registers VaultLAN's official AUMID under HKCU (no Administrator privileges required)
/// and extracts the official VaultLAN PNG icon into `app_data_dir` so all Windows Toasts
/// display "VaultLAN" with the official icon instead of falling back to "Windows PowerShell".
pub fn initialize(app: &AppHandle) {
    let icon_path = app
        .path()
        .app_data_dir()
        .ok()
        .and_then(|dir| {
            std::fs::create_dir_all(&dir).ok()?;
            let path = dir.join("vaultlan-toast-icon.png");
            let needs_write = std::fs::metadata(&path)
                .map(|meta| meta.len() != ICON_BYTES.len() as u64)
                .unwrap_or(true);
            if needs_write {
                std::fs::write(&path, ICON_BYTES).ok()?;
            }
            Some(path)
        });

    #[cfg(windows)]
    {
        register_hkcu_aumid(icon_path.as_deref());
    }

    #[cfg(not(windows))]
    {
        let _ = icon_path;
    }
}

pub fn show_toast(app: &AppHandle, title: String, body: String) {
    #[cfg(windows)]
    {
        let _ = app;
        tauri::async_runtime::spawn_blocking(move || {
            if let Err(err) = dispatch_winrt_toast(&title, &body, None) {
                eprintln!("vaultlan_win_toast_failed: {err}");
            }
        });
    }

    #[cfg(not(windows))]
    {
        use tauri_plugin_notification::NotificationExt;
        let app = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            if app
                .notification()
                .builder()
                .title(title)
                .body(body)
                .show()
                .is_err()
            {
                eprintln!("vaultlan_native_notification_failed");
            }
        });
    }
}

pub fn show_two_fa_toast(
    app: &AppHandle,
    title: String,
    body: String,
    code: String,
    copy_label: String,
) {
    show_copy_action_toast(app, title, body, code, copy_label);
}

pub fn show_copy_action_toast(
    app: &AppHandle,
    title: String,
    body: String,
    copy_value: String,
    copy_label: String,
) {
    #[cfg(windows)]
    {
        let _ = app;
        tauri::async_runtime::spawn_blocking(move || {
            if let Err(err) = dispatch_winrt_toast(&title, &body, Some((&copy_value, &copy_label)))
            {
                eprintln!("vaultlan_copy_toast_failed: {err}");
            }
        });
    }

    #[cfg(not(windows))]
    {
        let _ = (copy_value, copy_label);
        show_toast(app, title, body);
    }
}

#[cfg(windows)]
fn register_hkcu_aumid(icon_path: Option<&std::path::Path>) {
    use windows_sys::Win32::{
        Foundation::ERROR_SUCCESS,
        System::Registry::{
            HKEY, HKEY_CURRENT_USER, KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ, RegCloseKey,
            RegCreateKeyExW, RegSetValueExW,
        },
        UI::Shell::SetCurrentProcessExplicitAppUserModelID,
    };

    let aumid_w = wide(AUMID);
    // Bind current process explicitly to VaultLAN's AUMID so Windows Action Center groups cleanly.
    unsafe {
        let _ = SetCurrentProcessExplicitAppUserModelID(aumid_w.as_ptr());
    }

    let subkey = wide(&format!(r"Software\Classes\AppUserModelId\{AUMID}"));
    let mut hkey: HKEY = std::ptr::null_mut();
    let status = unsafe {
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            std::ptr::null(),
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            std::ptr::null(),
            &mut hkey,
            std::ptr::null_mut(),
        )
    };
    if status != ERROR_SUCCESS || hkey.is_null() {
        eprintln!("vaultlan_aumid_reg_create_failed: {status}");
        return;
    }

    let set_sz = |name: &str, value: &str| {
        let name_w = wide(name);
        let value_w = wide(value);
        let byte_len = u32::try_from(value_w.len() * std::mem::size_of::<u16>()).unwrap_or(0);
        unsafe {
            let _ = RegSetValueExW(
                hkey,
                name_w.as_ptr(),
                0,
                REG_SZ,
                value_w.as_ptr().cast::<u8>(),
                byte_len,
            );
        }
    };

    set_sz("DisplayName", DISPLAY_NAME);
    set_sz("IconBackgroundColor", ICON_BG_COLOR);
    if let Some(path) = icon_path
        && let Some(path_str) = path.to_str()
    {
        // Strip extended-length \\?\ prefix if present so Toast Shell resolves IconUri cleanly.
        let clean = path_str.strip_prefix(r"\\?\").unwrap_or(path_str);
        set_sz("IconUri", clean);
    }

    unsafe {
        let _ = RegCloseKey(hkey);
    }
}

#[cfg(windows)]
fn dispatch_winrt_toast(
    title: &str,
    body: &str,
    two_fa_action: Option<(&str, &str)>,
) -> windows::core::Result<()> {
    use windows::{
        Data::Xml::Dom::XmlDocument,
        Foundation::TypedEventHandler,
        UI::Notifications::{ToastActivatedEventArgs, ToastNotification, ToastNotificationManager},
        core::{HSTRING, IInspectable, Interface},
    };

    let actions_xml = match two_fa_action {
        Some((code, copy_label)) => format!(
            r#"<actions><action content="{}" arguments="copy:{}" activationType="foreground" /></actions>"#,
            xml_escape(copy_label),
            xml_escape(code),
        ),
        None => String::new(),
    };

    let xml_str = format!(
        r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual>{}</toast>"#,
        xml_escape(title),
        xml_escape(body),
        actions_xml,
    );

    let doc = XmlDocument::new()?;
    doc.LoadXml(&HSTRING::from(xml_str))?;
    let toast = ToastNotification::CreateToastNotification(&doc)?;

    if two_fa_action.is_some() {
        let handler = TypedEventHandler::<ToastNotification, IInspectable>::new(
            |_sender, args: windows::core::Ref<'_, IInspectable>| {
                if let Some(inspectable) = args.as_ref()
                    && let Ok(activated) = inspectable.cast::<ToastActivatedEventArgs>()
                    && let Ok(arg_str) = activated.Arguments()
                {
                    let raw = arg_str.to_string_lossy();
                    if let Some(value) = raw.strip_prefix("copy:")
                        && !value.is_empty()
                        && value.len() <= 256
                    {
                        let _ = crate::lan::exchange::write_clipboard_text(value.to_owned());
                    }
                }
                Ok(())
            },
        );
        let _ = toast.Activated(&handler);
    }

    let notifier = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(AUMID))?;
    notifier.Show(&toast)?;
    Ok(())
}

#[cfg(windows)]
fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        if ch.is_control() && ch != '\n' {
            continue;
        }
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_xml_and_strips_control_chars() {
        assert_eq!(
            xml_escape("Bank <Atlas> & \"2FA\" 'ok'\u{0007}\nLine2"),
            "Bank &lt;Atlas&gt; &amp; &quot;2FA&quot; &apos;ok&apos;\nLine2"
        );
    }
}
