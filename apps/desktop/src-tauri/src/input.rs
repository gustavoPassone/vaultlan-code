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

#[cfg(windows)]
mod platform {
    use super::*;
    use crate::lan::protocol::Button;
    use windows_sys::Win32::{
        System::Power::SetSuspendState,
        UI::{
            Input::KeyboardAndMouse::*,
            WindowsAndMessaging::{HWND_BROADCAST, SC_MONITORPOWER, SendNotifyMessageW, WM_SYSCOMMAND},
        },
    };

    pub fn lock() {
        // This locks the current interactive Windows session and does not pass arguments.
        unsafe {
            windows_sys::Win32::System::Shutdown::LockWorkStation();
        }
    }

    fn sleep_pc() {
        // Suspend to sleep (hibernate=false, force=false, disableWakeEvent=false).
        unsafe {
            SetSuspendState(false, false, false);
        }
    }

    fn display_off() {
        // Non-blocking broadcast monitor power-off command.
        unsafe {
            SendNotifyMessageW(HWND_BROADCAST, WM_SYSCOMMAND, SC_MONITORPOWER as usize, 2);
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
                Macro::NavBack => press(&[VK_MENU, VK_LEFT]),
                Macro::NavForward => press(&[VK_MENU, VK_RIGHT]),
                Macro::TabPrev => press(&[VK_CONTROL, VK_SHIFT, VK_TAB]),
                Macro::TabNext => press(&[VK_CONTROL, VK_TAB]),
                Macro::ToggleFullscreen => press(&[VK_F11]),
                Macro::SwitchWindow => press(&[VK_MENU, VK_TAB]),
                Macro::ShowDesktop => press(&[VK_LWIN, VK_D]),
                Macro::Screenshot => press(&[VK_LWIN, VK_SHIFT, VK_S]),
                Macro::OpenTaskManager => press(&[VK_CONTROL, VK_SHIFT, VK_ESCAPE]),
                Macro::OpenCalc => {
                    if let Some(root) = std::env::var_os("SystemRoot") {
                        let path = std::path::PathBuf::from(root)
                            .join("System32")
                            .join("calc.exe");
                        let _ = std::process::Command::new(path).spawn();
                    }
                }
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
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lan::protocol::MacroError;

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
            "NAV_BACK",
            "NAV_FORWARD",
            "TAB_PREV",
            "TAB_NEXT",
            "TOGGLE_FULLSCREEN",
            "SWITCH_WINDOW",
            "SHOW_DESKTOP",
            "MUTE_MIC",
            "SCREENSHOT",
            "OPEN_CALC",
            "OPEN_TASK_MANAGER",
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
            "POWERSHELL",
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
}
