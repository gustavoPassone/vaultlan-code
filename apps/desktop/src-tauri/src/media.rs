use crate::lan::protocol::{MediaAction, MediaCommand, MediaEndpoint, MediaState};

pub async fn snapshot() -> Option<MediaState> {
    tokio::task::spawn_blocking(platform::snapshot)
        .await
        .ok()
        .flatten()
}

pub async fn command(command: MediaCommand) {
    if !command.targets_desktop() {
        return;
    }
    let _ = tokio::task::spawn_blocking(move || platform::command(command.action)).await;
}

pub async fn mute_microphone() {
    let _ = tokio::task::spawn_blocking(platform::mute_microphone).await;
}

pub fn is_mic_muted_blocking() -> bool {
    platform::is_mic_muted()
}

fn friendly_aumid_label(raw: &str) -> String {
    let lower = raw.to_ascii_lowercase();
    if lower.contains("spotify") {
        return "Spotify".into();
    }
    if lower.contains("chrome") {
        return "Chrome".into();
    }
    if lower.contains("msedge") || lower.contains("edge") {
        return "Microsoft Edge".into();
    }
    if lower.contains("firefox") {
        return "Firefox".into();
    }
    if lower.contains("brave") {
        return "Brave".into();
    }
    if lower.contains("vlc") {
        return "VLC".into();
    }
    if lower.contains("zune") || lower.contains("mediaplayer") {
        return "Media Player".into();
    }
    let segment = raw
        .rsplit(['\\', '/', '!'])
        .next()
        .unwrap_or(raw)
        .strip_suffix(".exe")
        .or_else(|| raw.rsplit(['\\', '/', '!']).next().and_then(|s| s.strip_suffix(".EXE")))
        .unwrap_or_else(|| raw.rsplit(['\\', '/', '!']).next().unwrap_or(raw));
    let cleaned: String = segment
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, ' ' | '-' | '.'))
        .take(32)
        .collect();
    cleaned.trim().to_owned()
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ptr::null;
    use windows::{
        Media::Control::{
            GlobalSystemMediaTransportControlsSession as Session,
            GlobalSystemMediaTransportControlsSessionManager as Manager,
            GlobalSystemMediaTransportControlsSessionPlaybackStatus as Playback,
        },
        Win32::{
            Media::Audio::{
                EDataFlow, Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator,
                MMDeviceEnumerator, eCapture, eConsole, eRender,
            },
            System::{
                Com::{CLSCTX_ALL, CoCreateInstance},
                WinRT::{RO_INIT_MULTITHREADED, RoInitialize, RoUninitialize},
            },
        },
    };

    struct Apartment;
    impl Apartment {
        fn enter() -> windows::core::Result<Self> {
            // Match initialization with uninitialization on this worker thread.
            unsafe {
                RoInitialize(RO_INIT_MULTITHREADED)?;
            }
            Ok(Self)
        }
    }
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { RoUninitialize() };
        }
    }

    fn session() -> windows::core::Result<Session> {
        Manager::RequestAsync()?.join()?.GetCurrentSession()
    }

    fn endpoint(flow: EDataFlow) -> windows::core::Result<IAudioEndpointVolume> {
        // The apartment lives for the duration of this call and use of the endpoint.
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            enumerator
                .GetDefaultAudioEndpoint(flow, eConsole)?
                .Activate(CLSCTX_ALL, None)
        }
    }

    pub fn snapshot() -> Option<MediaState> {
        let _apartment = Apartment::enter().ok()?;
        let mut state = MediaState {
            source: Some(MediaEndpoint::Desktop),
            ..MediaState::default()
        };
        if let Ok(volume) = endpoint(eRender) {
            unsafe {
                state.volume_percent = (volume
                    .GetMasterVolumeLevelScalar()
                    .unwrap_or(0.0)
                    .clamp(0.0, 1.0)
                    * 100.0)
                    .round() as u8;
                state.is_muted = volume.GetMute().is_ok_and(|value| value.as_bool());
            }
        }
        if let Ok(session) = session() {
            if let Ok(aumid) = session.SourceAppUserModelId() {
                state.app_name = friendly_aumid_label(&aumid.to_string_lossy());
            }
            state.is_playing = session
                .GetPlaybackInfo()
                .and_then(|info| info.PlaybackStatus())
                .is_ok_and(|status| status == Playback::Playing);
            if let Ok(properties) = session
                .TryGetMediaPropertiesAsync()
                .and_then(|call| call.join())
            {
                state.title = properties.Title().map_or_else(
                    |_| String::new(),
                    |value| value.to_string_lossy().chars().take(256).collect(),
                );
                state.artist = properties.Artist().map_or_else(
                    |_| String::new(),
                    |value| value.to_string_lossy().chars().take(256).collect(),
                );
            }
        }
        Some(state)
    }

    pub fn command(action: MediaAction) -> windows::core::Result<()> {
        let _apartment = Apartment::enter()?;
        match action {
            MediaAction::VolumeSet { volume_percent } if volume_percent <= 100 => unsafe {
                endpoint(eRender)?
                    .SetMasterVolumeLevelScalar(f32::from(volume_percent) / 100.0, null())?;
            },
            MediaAction::VolumeSet { .. } => {}
            MediaAction::MuteToggle => toggle(eRender)?,
            action => {
                let session = session()?;
                match action {
                    MediaAction::PlayPause => {
                        session.TryTogglePlayPauseAsync()?.join()?;
                    }
                    MediaAction::Next => {
                        session.TrySkipNextAsync()?.join()?;
                    }
                    MediaAction::Prev => {
                        session.TrySkipPreviousAsync()?.join()?;
                    }
                    _ => {}
                }
            }
        }
        Ok(())
    }

    fn toggle(flow: EDataFlow) -> windows::core::Result<()> {
        let volume = endpoint(flow)?;
        unsafe { volume.SetMute(!volume.GetMute()?.as_bool(), null()) }
    }

    pub fn mute_microphone() -> windows::core::Result<()> {
        let _apartment = Apartment::enter()?;
        toggle(eCapture)
    }

    pub fn is_mic_muted() -> bool {
        let Ok(_apartment) = Apartment::enter() else {
            return false;
        };
        endpoint(eCapture)
            .ok()
            .and_then(|volume| unsafe { volume.GetMute().ok() })
            .is_some_and(|muted| muted.as_bool())
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn snapshot() -> Option<MediaState> {
        None
    }
    pub fn command(_: MediaAction) {}
    pub fn mute_microphone() {}
    pub fn is_mic_muted() -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use crate::lan::protocol::{MediaAction, MediaCommand, MediaEndpoint, MediaState};

    #[test]
    fn media_direction_prevents_command_and_state_loops() {
        let android_cmd = MediaCommand::for_android(MediaAction::PlayPause);
        assert!(!android_cmd.targets_desktop());

        let desktop_cmd = MediaCommand {
            target: Some(MediaEndpoint::Desktop),
            action: MediaAction::PlayPause,
        };
        assert!(desktop_cmd.targets_desktop());

        let legacy_cmd: MediaCommand =
            serde_json::from_str(r#"{"command":"VOLUME_SET","volumePercent":55}"#).expect("valid");
        assert!(legacy_cmd.targets_desktop());
        assert_eq!(
            legacy_cmd.action,
            MediaAction::VolumeSet { volume_percent: 55 }
        );

        let pc_state = MediaState {
            source: Some(MediaEndpoint::Desktop),
            ..MediaState::default()
        };
        assert!(!pc_state.is_from_android());

        let phone_state = MediaState {
            source: Some(MediaEndpoint::Android),
            app_name: "Spotify".into(),
            ..MediaState::default()
        };
        assert!(phone_state.is_from_android());
    }
}
