use crate::lan::protocol::{MediaCommand, MediaState};

pub async fn snapshot() -> Option<MediaState> {
    tokio::task::spawn_blocking(platform::snapshot)
        .await
        .ok()
        .flatten()
}

pub async fn command(command: MediaCommand) {
    let _ = tokio::task::spawn_blocking(move || platform::command(command)).await;
}

pub async fn mute_microphone() {
    let _ = tokio::task::spawn_blocking(platform::mute_microphone).await;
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
        let mut state = MediaState::default();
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

    pub fn command(command: MediaCommand) -> windows::core::Result<()> {
        let _apartment = Apartment::enter()?;
        match command {
            MediaCommand::VolumeSet { volume_percent } if volume_percent <= 100 => unsafe {
                endpoint(eRender)?
                    .SetMasterVolumeLevelScalar(f32::from(volume_percent) / 100.0, null())?;
            },
            MediaCommand::VolumeSet { .. } => {}
            MediaCommand::MuteToggle => toggle(eRender)?,
            action => {
                let session = session()?;
                match action {
                    MediaCommand::PlayPause => {
                        session.TryTogglePlayPauseAsync()?.join()?;
                    }
                    MediaCommand::Next => {
                        session.TrySkipNextAsync()?.join()?;
                    }
                    MediaCommand::Prev => {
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
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn snapshot() -> Option<MediaState> {
        None
    }
    pub fn command(_: MediaCommand) {}
    pub fn mute_microphone() {}
}
