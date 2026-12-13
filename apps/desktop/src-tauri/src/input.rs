use crate::lan::protocol::{InputEvent, Macro};

pub async fn apply(input: InputEvent) {
    if let InputEvent::Macro {
        macro_id: Macro::MuteMic,
    } = input
    {
        crate::media::mute_microphone().await;
    } else {
        let _ = tokio::task::spawn_blocking(move || platform::apply(input)).await;
    }
}

pub fn lock() {
    platform::lock();
}

pub fn sleep_pc() {
    platform::sleep_pc();
}

pub fn display_off() {
    platform::display_off();
}

pub async fn press_vk_combo(vks: Vec<u16>) {
    if vks.is_empty() || vks.len() > 5 {
        return;
    }
    let _ = tokio::task::spawn_blocking(move || platform::press_combo(&vks)).await;
}

pub async fn type_text_chunked(text: String) {
    if text.is_empty() || text.len() > 2048 {
        return;
    }
    let _ = tokio::task::spawn_blocking(move || platform::type_text(&text)).await;
}

#[cfg(windows)]
mod platform {
    use super::*;
    use crate::lan::protocol::Button;
    use std::path::PathBuf;
    use windows_sys::Win32::{
        System::{
            Power::SetSuspendState,
            Registry::{HKEY_CLASSES_ROOT, HKEY_CURRENT_USER, KEY_READ, REG_SZ, RegCloseKey, RegOpenKeyExW, RegQueryValueExW},
        },
        UI::{
            Input::KeyboardAndMouse::*,
            Shell::ShellExecuteW,
            WindowsAndMessaging::{
                HWND_BROADCAST, SC_MONITORPOWER, SW_SHOWNORMAL, SendNotifyMessageW, WM_SYSCOMMAND,
            },
        },
    };

    pub fn lock() {
        // This locks the current interactive Windows session and does not pass arguments.
        unsafe {
            windows_sys::Win32::System::Shutdown::LockWorkStation();
        }
    }

    pub fn sleep_pc() {
        // Suspend to sleep (hibernate=false, force=false, disableWakeEvent=false).
        unsafe {
            SetSuspendState(false, false, false);
        }
    }

    pub fn display_off() {
        // Non-blocking broadcast monitor power-off command.
        unsafe {
            SendNotifyMessageW(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER as usize, 2);
        }
    }

    pub fn press_combo(keys: &[u16]) {
        press(keys);
    }

    pub fn type_text(text: &str) {
        if text
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\n' | '\u{8}'))
        {
            return;
        }
        let mut keys = Vec::with_capacity(text.len().min(2048) * 2);
        for unit in text.encode_utf16() {
            let (vk, scan, flags) = match unit {
                10 => (VK_RETURN, 0, 0),
                8 => (VK_BACK, 0, 0),
                _ => (0, unit, KEYEVENTF_UNICODE),
            };
            keys.extend([
                keyboard(vk, scan, flags),
                keyboard(vk, scan, flags | KEYEVENTF_KEYUP),
            ]);
        }
        inject(&keys);
    }

    fn spawn_system_exe(relative_parts: &[&str]) {
        if let Some(root) = std::env::var_os("SystemRoot") {
            let mut path = PathBuf::from(root);
            for part in relative_parts {
                path.push(part);
            }
            if path.is_file() {
                let _ = std::process::Command::new(path).spawn();
            }
        }
    }

    fn read_reg_string(root: windows_sys::Win32::System::Registry::HKEY, subkey: &str, value_name: Option<&str>) -> Option<String> {
        let subkey_w: Vec<u16> = subkey.encode_utf16().chain([0]).collect();
        let value_w: Option<Vec<u16>> = value_name.map(|v| v.encode_utf16().chain([0]).collect());
        let mut hkey = std::ptr::null_mut();
        unsafe {
            if RegOpenKeyExW(root, subkey_w.as_ptr(), 0, KEY_READ, &mut hkey) != 0 {
                return None;
            }
            let val_ptr = value_w.as_ref().map_or(std::ptr::null(), |v| v.as_ptr());
            let mut kind: u32 = 0;
            let mut size: u32 = 0;
            let probe = RegQueryValueExW(hkey, val_ptr, std::ptr::null_mut(), &mut kind, std::ptr::null_mut(), &mut size);
            if probe != 0 || size == 0 || size > 4096 || (kind != REG_SZ && kind != 2) {
                RegCloseKey(hkey);
                return None;
            }
            let mut buf = vec![0u16; (size as usize).div_ceil(2)];
            let read = RegQueryValueExW(hkey, val_ptr, std::ptr::null_mut(), &mut kind, buf.as_mut_ptr().cast::<u8>(), &mut size);
            RegCloseKey(hkey);
            if read != 0 {
                return None;
            }
            let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            Some(String::from_utf16_lossy(&buf[..len]))
        }
    }

    fn extract_exe_path(command: &str) -> Option<PathBuf> {
        let trimmed = command.trim();
        let candidate = if let Some(rest) = trimmed.strip_prefix('"') {
            rest.split('"').next()?
        } else {
            trimmed.split_whitespace().next()?
        };
        let path = PathBuf::from(candidate);
        (path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("exe")) && path.is_file())
            .then_some(path)
    }

    fn open_default_browser() {
        // Resolve the user's configured HTTPS browser executable from HKCU/HKCR without invoking a shell or external URL.
        if let Some(prog_id) = read_reg_string(
            HKEY_CURRENT_USER,
            r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice",
            Some("ProgId"),
        ) && !prog_id.is_empty()
            && !prog_id.contains(['\\', '/', '\0'])
            && let Some(cmd) = read_reg_string(
                HKEY_CLASSES_ROOT,
                &format!(r"{prog_id}\shell\open\command"),
                None,
            )
            && let Some(exe) = extract_exe_path(&cmd)
            && std::process::Command::new(exe).spawn().is_ok()
        {
            return;
        }
        // Fallback: open HTTPS handler via ShellExecuteW
        let verb: Vec<u16> = "open".encode_utf16().chain([0]).collect();
        let target: Vec<u16> = "https://vaultlan.com".encode_utf16().chain([0]).collect();
        unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                verb.as_ptr(),
                target.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            );
        }
    }

    pub fn apply(input: InputEvent) {
        match input {
            InputEvent::MouseMove { dx, dy } => inject(&[mouse(
                dx.clamp(-800, 800),
                dy.clamp(-800, 800),
                0,
                MOUSEEVENTF_MOVE,
            )]),
            InputEvent::MouseClick { button } => {
                let (down, up) = match button {
                    Button::Left => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP),
                    Button::Right => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP),
                };
                inject(&[mouse(0, 0, 0, down), mouse(0, 0, 0, up)]);
            }
            InputEvent::Scroll { dy } => inject(&[mouse(
                0,
                0,
                (dy.clamp(-10, 10) * 120) as u32,
                MOUSEEVENTF_WHEEL,
            )]),
            InputEvent::KeyText { text } => {
                if text.len() > 256
                    || text
                        .chars()
                        .any(|c| c.is_control() && !matches!(c, '\n' | '\u{8}'))
                {
                    return;
                }
                let mut keys = Vec::with_capacity(text.len() * 2);
                for unit in text.encode_utf16() {
                    let (vk, scan, flags) = match unit {
                        10 => (VK_RETURN, 0, 0),
                        8 => (VK_BACK, 0, 0),
                        _ => (0, unit, KEYEVENTF_UNICODE),
                    };
                    keys.extend([
                        keyboard(vk, scan, flags),
                        keyboard(vk, scan, flags | KEYEVENTF_KEYUP),
                    ]);
                }
                inject(&keys);
            }
            InputEvent::Macro { macro_id } => match macro_id {
                Macro::LockPc => lock(),
                Macro::SleepPc => sleep_pc(),
                Macro::DisplayOff => display_off(),
                Macro::SlideStart => press(&[VK_F5]),
                Macro::SlideNext => press(&[VK_RIGHT]),
                Macro::SlidePrev => press(&[VK_LEFT]),
                Macro::SlideBlackScreen => press(&[VK_B]),
                Macro::SlideExit => press(&[VK_ESCAPE]),
                Macro::VideoSeekBack => press(&[VK_J]),
                Macro::VideoSeekFwd => press(&[VK_L]),
                Macro::VideoFullscreen => press(&[VK_F]),
                Macro::VideoCaptions => press(&[VK_C]),
                Macro::VideoMute => press(&[VK_M]),
                Macro::NavBack => press(&[VK_MENU, VK_LEFT]),
                Macro::NavForward => press(&[VK_MENU, VK_RIGHT]),
                Macro::TabPrev => press(&[VK_CONTROL, VK_SHIFT, VK_TAB]),
                Macro::TabNext => press(&[VK_CONTROL, VK_TAB]),
                Macro::TabNew => press(&[VK_CONTROL, VK_T]),
                Macro::TabClose => press(&[VK_CONTROL, VK_W]),
                Macro::TabReopen => press(&[VK_CONTROL, VK_SHIFT, VK_T]),
                Macro::PageReload => press(&[VK_F5]),
                Macro::EditSave => press(&[VK_CONTROL, VK_S]),
                Macro::EditUndo => press(&[VK_CONTROL, VK_Z]),
                Macro::EditRedo => press(&[VK_CONTROL, VK_Y]),
                Macro::EditFind => press(&[VK_CONTROL, VK_F]),
                Macro::ToggleFullscreen => press(&[VK_F11]),
                Macro::SwitchWindow => press(&[VK_MENU, VK_TAB]),
                Macro::ShowDesktop => press(&[VK_LWIN, VK_D]),
                Macro::WindowMinimize => press(&[VK_LWIN, VK_DOWN]),
                Macro::Screenshot => press(&[VK_LWIN, VK_SHIFT, VK_S]),
                Macro::OpenTaskManager => press(&[VK_CONTROL, VK_SHIFT, VK_ESCAPE]),
                Macro::OpenCalc => spawn_system_exe(&["System32", "calc.exe"]),
                Macro::OpenExplorer => spawn_system_exe(&["explorer.exe"]),
                Macro::OpenNotepad => spawn_system_exe(&["System32", "notepad.exe"]),
                Macro::OpenBrowser => open_default_browser(),
                Macro::MuteMic => {}
            },
        }
    }

    fn press(keys: &[u16]) {
        let events: Vec<_> = keys
            .iter()
            .map(|key| keyboard(*key, 0, 0))
            .chain(
                keys.iter()
                    .rev()
                    .map(|key| keyboard(*key, 0, KEYEVENTF_KEYUP)),
            )
            .collect();
        inject(&events);
    }

    fn inject(events: &[INPUT]) {
        if events.is_empty() {
            return;
        }
        // The union member and INPUT type agree, and the slice stays live throughout SendInput.
        unsafe {
            SendInput(
                events.len() as u32,
                events.as_ptr(),
                size_of::<INPUT>() as i32,
            );
        }
    }

    fn keyboard(vk: u16, scan: u16, flags: u32) -> INPUT {
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: scan,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }

    fn mouse(dx: i32, dy: i32, data: u32, flags: u32) -> INPUT {
        INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx,
                    dy,
                    mouseData: data,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn apply(_: InputEvent) {}
    pub fn lock() {}
    pub fn sleep_pc() {}
    pub fn display_off() {}
    pub fn press_combo(_: &[u16]) {}
    pub fn type_text(_: &str) {}
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lan::protocol::{MacroError, valid_dial_number};

    #[test]
    fn macros_accept_fixed_identifiers() {
        for name in [
            "LOCK_PC",
            "SLEEP_PC",
            "DISPLAY_OFF",
            "SLIDE_START",
            "SLIDE_NEXT",
            "SLIDE_PREV",
            "SLIDE_BLACK_SCREEN",
            "SLIDE_EXIT",
            "VIDEO_SEEK_BACK",
            "VIDEO_SEEK_FWD",
            "VIDEO_FULLSCREEN",
            "VIDEO_CAPTIONS",
            "VIDEO_MUTE",
            "NAV_BACK",
            "NAV_FORWARD",
            "TAB_PREV",
            "TAB_NEXT",
            "TAB_NEW",
            "TAB_CLOSE",
            "TAB_REOPEN",
            "PAGE_RELOAD",
            "EDIT_SAVE",
            "EDIT_UNDO",
            "EDIT_REDO",
            "EDIT_FIND",
            "TOGGLE_FULLSCREEN",
            "SWITCH_WINDOW",
            "SHOW_DESKTOP",
            "WINDOW_MINIMIZE",
            "MUTE_MIC",
            "SCREENSHOT",
            "OPEN_CALC",
            "OPEN_TASK_MANAGER",
            "OPEN_EXPLORER",
            "OPEN_BROWSER",
            "OPEN_NOTEPAD",
        ] {
            assert!(Macro::parse(name).is_ok(), "expected {name} in allowlist");
            assert!(
                serde_json::from_value::<InputEvent>(
                    serde_json::json!({"kind":"MACRO","macroId":name})
                )
                .is_ok()
            );
        }
        for name in [
            "CALC.EXE",
            "OPEN_CALC extra",
            "RUN_COMMAND",
            "SHUTDOWN_PC",
            "CMD_EXE",
            "",
        ] {
            assert_eq!(Macro::parse(name), Err(MacroError::UnknownMacro));
            assert!(
                serde_json::from_value::<InputEvent>(
                    serde_json::json!({"kind":"MACRO","macroId":name})
                )
                .is_err()
            );
        }
    }

    #[test]
    fn dial_number_validation_rejects_injection() {
        assert!(valid_dial_number("+55 11 99999-8888"));
        assert!(valid_dial_number("(11) 3000-1234"));
        assert!(valid_dial_number("190"));
        assert!(!valid_dial_number("12"));
        assert!(!valid_dial_number("tel:12345"));
        assert!(!valid_dial_number("12345;rm -rf"));
        assert!(!valid_dial_number("+++---"));
        assert!(!valid_dial_number("1234567890123456789012345"));
    }
}
