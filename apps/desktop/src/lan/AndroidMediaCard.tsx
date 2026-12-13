import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertTriangle,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  BreadcrumbPath,
  InsetGroup,
  InsetRow,
  SectionHeading,
  Slider,
} from "../components/ui";
import type { Snapshot } from "./api";

export interface AndroidMediaState {
  source?: "DESKTOP" | "ANDROID";
  appName?: string;
  title: string;
  artist: string;
  isPlaying: boolean;
  volumePercent: number;
  isMuted: boolean;
  unavailableReason?: "PERMISSION_REQUIRED" | null;
}

type MediaActionPayload =
  | { command: "PLAY_PAUSE" }
  | { command: "NEXT" }
  | { command: "PREV" }
  | { command: "MUTE_TOGGLE" }
  | { command: "VOLUME_SET"; volumePercent: number };

const SLIDER_LOCK_MS = 350;
const SLIDER_THROTTLE_MS = 50;

export function useAndroidMedia(connected: boolean) {
  const [media, setMedia] = useState<AndroidMediaState | null>(null);

  useEffect(() => {
    if (!connected || !isTauri()) {
      setMedia(null);
      return;
    }
    let alive = true;
    let updated = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      dispose = await listen<AndroidMediaState | null>("lan:android-media", ({ payload }) => {
        updated = true;
        if (!alive) return;
        if (payload && payload.source && payload.source !== "ANDROID") return;
        setMedia(payload);
      });
      if (!alive) {
        dispose();
        return;
      }
      const initial = await invoke<AndroidMediaState | null>("get_android_media_state");
      if (alive && !updated) setMedia(initial);
    })().catch(() => {});

    return () => {
      alive = false;
      dispose?.();
    };
  }, [connected]);

  return media;
}

export function AndroidMediaCard({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const connected = snapshot.phase === "connected" && !!snapshot.peer;
  const mediaSupported = snapshot.deviceStatus?.features?.includes("media") ?? false;
  const media = useAndroidMedia(connected && mediaSupported);

  const [displayVolume, setDisplayVolume] = useState(0);
  const draggingRef = useRef(false);
  const ignoreNetworkUntilRef = useRef(0);
  const lastSentAtRef = useRef(0);

  // Sync incoming phone volume ONLY outside active drag + 350ms post-release cooldown
  useEffect(() => {
    if (!media) return;
    if (draggingRef.current) return;
    const now = Date.now();
    if (now < ignoreNetworkUntilRef.current) {
      const remaining = ignoreNetworkUntilRef.current - now;
      const timer = window.setTimeout(() => {
        if (!draggingRef.current) {
          setDisplayVolume(media.volumePercent);
        }
      }, remaining + 16);
      return () => window.clearTimeout(timer);
    }
    setDisplayVolume(media.volumePercent);
  }, [media]);

  const sendCommand = useCallback((action: MediaActionPayload) => {
    if (!isTauri() || !connected || !mediaSupported) return;
    void invoke("send_android_media_command", { action }).catch(() => {});
  }, [connected, mediaSupported]);

  if (!connected || !mediaSupported) return null;

  const permissionRequired = media?.unavailableReason === "PERMISSION_REQUIRED";
  const hasTrack = Boolean(media?.title?.trim() || media?.isPlaying);
  const isPlaying = Boolean(media?.isPlaying);
  const isMuted = Boolean(media?.isMuted) || displayVolume === 0;
  const appName = media?.appName?.trim() || "";

  function handleSliderDragStart() {
    draggingRef.current = true;
  }

  function handleSliderChange(next: number) {
    setDisplayVolume(next);
    const now = Date.now();
    if (now - lastSentAtRef.current >= SLIDER_THROTTLE_MS) {
      lastSentAtRef.current = now;
      sendCommand({ command: "VOLUME_SET", volumePercent: Math.round(next) });
    }
  }

  function handleSliderCommit(finalValue: number) {
    draggingRef.current = false;
    ignoreNetworkUntilRef.current = Date.now() + SLIDER_LOCK_MS;
    setDisplayVolume(finalValue);
    sendCommand({ command: "VOLUME_SET", volumePercent: Math.round(finalValue) });
  }

  return (
    <section aria-label={t("media.phoneTitle")} data-bento-card="">
      <SectionHeading
        title={t("media.phoneTitle")}
        icon={<Music2 size={16} strokeWidth={1.75} />}
        action={appName && hasTrack ? <Badge variant="neutral">{appName}</Badge> : undefined}
      />

      <InsetGroup>
        {permissionRequired ? (
          <InsetRow className="grid gap-3">
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)] text-[var(--status-warning)]"
              >
                <AlertTriangle size={15} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="m-0 text-[0.875rem] font-semibold text-[var(--text-primary)]">
                  {t("media.permissionTitle")}
                </p>
                <p className="mt-0.5 mb-0 text-[0.78125rem] leading-snug text-[var(--text-secondary)]">
                  {t("media.permissionBody")}
                </p>
              </div>
            </div>
            <BreadcrumbPath
              prefix={t("media.androidPathPrefix")}
              segments={[
                t("media.androidPathSettings"),
                t("media.androidPathNotifications"),
                t("media.androidPathAccess"),
                t("brand"),
              ]}
            />
          </InsetRow>
        ) : (
          <InsetRow className="grid gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
                  isPlaying
                    ? "border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                    : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                }`}
              >
                <Music2 size={18} strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-[0.875rem] font-semibold text-[var(--text-primary)]">
                  {hasTrack ? media?.title : t("media.phoneIdle")}
                </p>
                {hasTrack && media?.artist && (
                  <p className="mt-0.5 mb-0 truncate text-[0.78125rem] text-[var(--text-secondary)]">
                    {media.artist}
                  </p>
                )}
              </div>
            </div>

            {hasTrack && (
              <div className="flex items-center justify-center gap-5 pt-0.5">
                <button
                  type="button"
                  aria-label={t("media.prev")}
                  title={t("media.prev")}
                  onClick={() => sendCommand({ command: "PREV" })}
                  className="vault-media-btn"
                >
                  <SkipBack size={17} strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={t(isPlaying ? "media.pause" : "media.play")}
                  title={t(isPlaying ? "media.pause" : "media.play")}
                  onClick={() => sendCommand({ command: "PLAY_PAUSE" })}
                  className="vault-media-btn vault-media-btn-primary"
                >
                  {isPlaying ? (
                    <Pause size={18} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Play size={18} strokeWidth={2} className="translate-x-[1px]" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={t("media.next")}
                  title={t("media.next")}
                  onClick={() => sendCommand({ command: "NEXT" })}
                  className="vault-media-btn"
                >
                  <SkipForward size={17} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}
          </InsetRow>
        )}

        <InsetRow className="flex items-center gap-3 py-2.5">
          <button
            type="button"
            disabled={!media}
            aria-label={t(isMuted ? "media.unmute" : "media.mute")}
            title={t(isMuted ? "media.unmute" : "media.mute")}
            onClick={() => sendCommand({ command: "MUTE_TOGGLE" })}
            className={`vault-btn vault-btn-ghost vault-btn-icon shrink-0 ${
              isMuted ? "text-[var(--status-warning)]" : "text-[var(--text-secondary)]"
            }`}
          >
            {isMuted ? (
              <VolumeX size={16} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Volume2 size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <Slider
            value={displayVolume}
            disabled={!media}
            ariaLabel={t("media.volumeLabel")}
            onDragStart={handleSliderDragStart}
            onChange={handleSliderChange}
            onCommit={handleSliderCommit}
            className="flex-1"
          />

          <span className="font-tabular w-9 shrink-0 text-right text-[0.75rem] font-medium text-[var(--text-secondary)]">
            {Math.round(displayVolume)}%
          </span>
        </InsetRow>
      </InsetGroup>
    </section>
  );
}
