use crate::lan::protocol::{ActiveWindowCategory, ActiveWindowState};

pub async fn snapshot(sleep_timer_remaining_sec: Option<u32>) -> ActiveWindowState {
    let mut state = tokio::task::spawn_blocking(platform::snapshot)
        .await
        .unwrap_or_default();
    state.sleep_timer_remaining_sec = sleep_timer_remaining_sec;
    state
}

pub fn classify_window(exe_name: &str, window_title: &str) -> (ActiveWindowCategory, String) {
    let exe_lower = exe_name.trim().to_ascii_lowercase();
    let title_lower = window_title.to_ascii_lowercase();

    // 1. Native presentation apps
    if exe_lower == "powerpnt.exe" {
        return (ActiveWindowCategory::Presentation, "PowerPoint".into());
    }
    if exe_lower == "keynote.exe" {
        return (ActiveWindowCategory::Presentation, "Keynote".into());
    }
    if exe_lower == "soffice.bin" && title_lower.contains("impress") {
        return (
            ActiveWindowCategory::Presentation,
            "LibreOffice Impress".into(),
        );
    }

    // 2. Native meeting apps
    if exe_lower == "discord.exe" {
        return (ActiveWindowCategory::Meeting, "Discord".into());
    }
    if exe_lower == "zoom.exe" {
        return (ActiveWindowCategory::Meeting, "Zoom".into());
    }
    if matches!(exe_lower.as_str(), "ms-teams.exe" | "teams.exe") {
        return (ActiveWindowCategory::Meeting, "Microsoft Teams".into());
    }
    if exe_lower == "webexmta.exe" || exe_lower == "ciscocollabhost.exe" {
        return (ActiveWindowCategory::Meeting, "Webex".into());
    }

    // 3. Native video / media apps
    if exe_lower == "vlc.exe" {
        return (ActiveWindowCategory::MediaVideo, "VLC".into());
    }
    if exe_lower == "mpv.exe" {
        return (ActiveWindowCategory::MediaVideo, "MPV".into());
    }
    if matches!(
        exe_lower.as_str(),
        "mpc-hc64.exe" | "mpc-hc.exe" | "wmplayer.exe" | "microsoft.media.player.exe"
    ) {
        return (ActiveWindowCategory::MediaVideo, "Media Player".into());
    }

    // 4. Native editors, IDEs & office apps
    if let Some(editor_label) = native_editor_label(&exe_lower) {
        return (ActiveWindowCategory::EditorCode, editor_label.into());
    }

    // 5. Browsers: inspect local title ONLY against fixed public app markers (never transmit tab title).
    if is_browser(&exe_lower) {
        if let Some(label) = browser_presentation(&title_lower) {
            return (ActiveWindowCategory::Presentation, label.into());
        }
        if let Some(label) = browser_meeting(&title_lower) {
            return (ActiveWindowCategory::Meeting, label.into());
        }
        if let Some(label) = browser_video(&title_lower) {
            return (ActiveWindowCategory::MediaVideo, label.into());
        }
        if let Some(label) = browser_editor(&title_lower) {
            return (ActiveWindowCategory::EditorCode, label.into());
        }
        return (ActiveWindowCategory::Browser, friendly_app_label(&exe_lower));
    }

    (ActiveWindowCategory::General, friendly_app_label(&exe_lower))
}

fn native_editor_label(exe_lower: &str) -> Option<&'static str> {
    match exe_lower {
        "code.exe" | "code - insiders.exe" => Some("VS Code"),
        "cursor.exe" => Some("Cursor"),
        "antigravity.exe" => Some("Antigravity"),
        "idea64.exe" => Some("IntelliJ IDEA"),
        "studio64.exe" => Some("Android Studio"),
        "pycharm64.exe" => Some("PyCharm"),
        "webstorm64.exe" => Some("WebStorm"),
        "devenv.exe" => Some("Visual Studio"),
        "winword.exe" => Some("Word"),
        "excel.exe" => Some("Excel"),
        "figma.exe" => Some("Figma"),
        "notion.exe" => Some("Notion"),
        "obsidian.exe" => Some("Obsidian"),
        "notepad.exe" => Some("Notepad"),
        "notepad++.exe" => Some("Notepad++"),
        "sublime_text.exe" => Some("Sublime Text"),
        _ => None,
    }
}

fn is_browser(exe_lower: &str) -> bool {
    matches!(
        exe_lower,
        "chrome.exe"
            | "msedge.exe"
            | "firefox.exe"
            | "brave.exe"
            | "opera.exe"
            | "opera_gx.exe"
            | "vivaldi.exe"
            | "arc.exe"
            | "zen.exe"
    )
}

fn browser_presentation(title_lower: &str) -> Option<&'static str> {
    if title_lower.contains("google slides")
        || title_lower.contains("apresentações google")
        || title_lower.contains("presentaciones de google")
    {
        Some("Google Slides")
    } else if title_lower.contains("canva") {
        Some("Canva")
    } else if title_lower.contains("powerpoint") {
        Some("PowerPoint")
    } else if title_lower.contains("pitch") && title_lower.contains("presentation") {
        Some("Pitch")
    } else if title_lower.contains("prezi") {
        Some("Prezi")
    } else {
        None
    }
}

fn browser_meeting(title_lower: &str) -> Option<&'static str> {
    if title_lower.contains("google meet")
        || title_lower.starts_with("meet -")
        || title_lower.starts_with("meet –")
    {
        Some("Google Meet")
    } else if title_lower.contains("microsoft teams") {
        Some("Microsoft Teams")
    } else if title_lower.contains("zoom")
        && (title_lower.contains("meeting")
            || title_lower.contains("reuni")
            || title_lower.contains("webinar"))
    {
        Some("Zoom")
    } else if title_lower.contains("discord") {
        Some("Discord")
    } else {
        None
    }
}

fn browser_video(title_lower: &str) -> Option<&'static str> {
    if title_lower.contains("youtube") {
        Some("YouTube")
    } else if title_lower.contains("netflix") {
        Some("Netflix")
    } else if title_lower.contains("prime video") {
        Some("Prime Video")
    } else if title_lower.contains("twitch") {
        Some("Twitch")
    } else if title_lower.contains("disney+") {
        Some("Disney+")
    } else {
        None
    }
}

fn browser_editor(title_lower: &str) -> Option<&'static str> {
    if title_lower.contains("figma") {
        Some("Figma")
    } else if title_lower.contains("notion") {
        Some("Notion")
    } else if title_lower.contains("google docs") || title_lower.contains("documentos google") {
        Some("Google Docs")
    } else if title_lower.contains("google sheets") || title_lower.contains("planilhas google") {
        Some("Google Sheets")
    } else {
        None
    }
}

fn friendly_app_label(exe_lower: &str) -> String {
    match exe_lower {
        "chrome.exe" => "Chrome".into(),
        "msedge.exe" => "Microsoft Edge".into(),
        "firefox.exe" => "Firefox".into(),
        "brave.exe" => "Brave".into(),
        "opera.exe" | "opera_gx.exe" => "Opera".into(),
        "vivaldi.exe" => "Vivaldi".into(),
        "arc.exe" => "Arc".into(),
        "zen.exe" => "Zen".into(),
        "spotify.exe" => "Spotify".into(),
        "explorer.exe" => "Desktop".into(),
        "windowsterminal.exe" => "Terminal".into(),
        "slack.exe" => "Slack".into(),
        "vaultlan.exe" => "VaultLAN".into(),
        "" => "Desktop".into(),
        other => {
            let stem = other.strip_suffix(".exe").unwrap_or(other);
            let cleaned: String = stem
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '-' | '_'))
                .take(28)
                .collect();
            if cleaned.is_empty() {
                return "Desktop".into();
            }
            let mut chars = cleaned.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_ascii_uppercase(), chars.as_str()),
                None => "Desktop".into(),
            }
        }
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::path::Path;
    use windows_sys::Win32::{
        Foundation::CloseHandle,
        System::Threading::{
            OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW,
        },
        UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId},
    };

    pub fn snapshot() -> ActiveWindowState {
        let is_mic_muted = crate::media::is_mic_muted_blocking();
        let (exe_name, title) = foreground_process_info();
        let (category, app_label) = classify_window(&exe_name, &title);
        ActiveWindowState {
            category,
            app_label,
            is_mic_muted,
            sleep_timer_remaining_sec: None,
        }
    }

    fn foreground_process_info() -> (String, String) {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return (String::new(), String::new());
            }

            let mut title_buf = [0u16; 256];
            let title_len = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
            let title = if title_len > 0 {
                String::from_utf16_lossy(&title_buf[..title_len as usize])
            } else {
                String::new()
            };

            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == 0 {
                return (String::new(), title);
            }

            let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if handle.is_null() {
                return (String::new(), title);
            }

            let mut path_buf = [0u16; 520];
            let mut size = path_buf.len() as u32;
            let ok = QueryFullProcessImageNameW(handle, 0, path_buf.as_mut_ptr(), &mut size);
            CloseHandle(handle);

            let exe = if ok != 0 && size > 0 {
                let full = String::from_utf16_lossy(&path_buf[..size as usize]);
                Path::new(&full)
                    .file_name()
                    .and_then(|name| name.to_str())
                    .unwrap_or_default()
                    .to_owned()
            } else {
                String::new()
            };

            (exe, title)
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub fn snapshot() -> ActiveWindowState {
        ActiveWindowState {
            category: ActiveWindowCategory::General,
            app_label: "Desktop".into(),
            is_mic_muted: false,
            sleep_timer_remaining_sec: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_all_six_categories_accurately() {
        assert_eq!(
            classify_window("POWERPNT.EXE", "Q4 Roadmap - PowerPoint"),
            (ActiveWindowCategory::Presentation, "PowerPoint".into())
        );
        assert_eq!(
            classify_window("chrome.exe", "Pitch Deck - Google Slides - Google Chrome"),
            (ActiveWindowCategory::Presentation, "Google Slides".into())
        );
        assert_eq!(
            classify_window("Discord.exe", "#voice-room - Discord"),
            (ActiveWindowCategory::Meeting, "Discord".into())
        );
        assert_eq!(
            classify_window("chrome.exe", "Meet - abc-defg-hij - Google Chrome"),
            (ActiveWindowCategory::Meeting, "Google Meet".into())
        );
        assert_eq!(
            classify_window("vlc.exe", "Movie.mkv - VLC media player"),
            (ActiveWindowCategory::MediaVideo, "VLC".into())
        );
        assert_eq!(
            classify_window("firefox.exe", "Live Concert - YouTube — Mozilla Firefox"),
            (ActiveWindowCategory::MediaVideo, "YouTube".into())
        );
        assert_eq!(
            classify_window("Code.exe", "main.rs - vaultlan - Visual Studio Code"),
            (ActiveWindowCategory::EditorCode, "VS Code".into())
        );
        assert_eq!(
            classify_window("studio64.exe", "VaultLanApp.kt - Android Studio"),
            (ActiveWindowCategory::EditorCode, "Android Studio".into())
        );
        assert_eq!(
            classify_window("chrome.exe", "News Portal - Google Chrome"),
            (ActiveWindowCategory::Browser, "Chrome".into())
        );
        assert_eq!(
            classify_window("explorer.exe", "Downloads"),
            (ActiveWindowCategory::General, "Desktop".into())
        );
    }

    #[test]
    fn never_leaks_private_window_titles() {
        let (cat, label) = classify_window(
            "chrome.exe",
            "Banco Atlas - Saldo R$ 98.412,00 - Conta Corrente 12345 - Google Chrome",
        );
        assert_eq!(cat, ActiveWindowCategory::Browser);
        assert_eq!(label, "Chrome");
        assert!(!label.contains("Banco"));
        assert!(!label.contains("Saldo"));
    }
}
