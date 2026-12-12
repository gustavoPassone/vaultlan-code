"use client";

import type { RefObject } from "react";
import {
  BookOpen,
  Check,
  Command,
  FileText,
  Link2,
  MessageSquare,
  Music,
  Pause,
  Play,
  Send,
  Settings2,
  Share2,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Volume2,
  Wifi,
} from "lucide-react";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseCopy } from "./showcase-data";

export function AndroidAppMock({
  copy,
  isPlaying,
  androidPctRef,
  androidVolRef,
}: {
  copy: ShowcaseCopy;
  isPlaying: boolean;
  androidPctRef: RefObject<HTMLSpanElement | null>;
  androidVolRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <div className="stage-phone-frame" data-parallax-android>
      {/* Minimalist Phone Status Bar */}
      <div className="stage-phone-statusbar" aria-hidden>
        <span className="mono-data">9:41</span>
        <span className="stage-phone-camera-dot" />
        <span className="stage-phone-status-icons">
          <Wifi size={10} strokeWidth={2} />
          <span className="mono-data">{SHOWCASE_CONSTANTS.batteryPct}</span>
        </span>
      </div>

      {/* Android Screen Content */}
      <div className="stage-phone-screen">
        {/* Brand Header */}
        <div className="stage-phone-brandbar">
          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
            <span className="stage-shield-box sm" aria-hidden>
              <ShieldCheck size={11} strokeWidth={2} />
            </span>
            <span className="stage-phone-brand-text">{site.name}</span>
          </div>
          <span className="stage-connected-chip sm">
            <span className="status-led" aria-hidden />
            {copy.desktopDevice}
          </span>
        </div>

        {/* System-Status Active Session Header (Zero heavy card) */}
        <div className="stage-phone-session">
          <div className="stage-phone-eyebrow">{copy.activeSession}</div>
          <div className="stage-phone-pc-name">{copy.desktopDevice}</div>
          <div className="stage-phone-session-meta">
            <span className="stage-connected-chip sm">
              <span className="status-led" aria-hidden />
              {copy.encryptedBadge}
            </span>
            <span className="mono-data stage-phone-latency">{SHOWCASE_CONSTANTS.latencyMs}</span>
          </div>
        </div>

        {/* PC Media Player (Faithful to Android App: 3 centered transport buttons + VaultVolumeSlider) */}
        <div className="stage-phone-media">
          <div className="stage-phone-eyebrow">{copy.act3.playerSection}</div>
          <div className="stage-phone-media-card">
            <div className="stage-phone-media-head">
              <span className="stage-music-badge sm" aria-hidden>
                <Music size={13} strokeWidth={1.75} />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="stage-phone-track-title">{copy.act3.trackTitle}</div>
                <div className="stage-phone-track-sub">{copy.act3.trackArtist}</div>
              </div>
            </div>

            <div className="stage-phone-transport" aria-hidden>
              <span className="stage-transport-ghost">
                <SkipBack size={13} strokeWidth={1.75} />
              </span>
              <span className="stage-transport-primary" data-android-play-btn>
                {isPlaying ? (
                  <Pause size={13} strokeWidth={2.2} fill="currentColor" />
                ) : (
                  <Play size={13} strokeWidth={2.2} fill="currentColor" />
                )}
              </span>
              <span className="stage-transport-ghost">
                <SkipForward size={13} strokeWidth={1.75} />
              </span>
            </div>

            {/* Custom VaultVolumeSlider Replica (GPU scaleX fill + xPercent thumb) */}
            <div className="stage-phone-volume">
              <Volume2 size={12} strokeWidth={1.75} color="#9CA3AF" aria-hidden />
              <div className="stage-slider-track" aria-hidden>
                <div className="stage-slider-fill" data-android-vol-fill />
                <div className="stage-slider-thumb-rail" data-android-vol-thumb>
                  <span className="stage-slider-thumb" />
                </div>
              </div>
              <span ref={androidVolRef} className="mono-data stage-phone-vol-val">
                {`${SHOWCASE_CONSTANTS.volumeStart}%`}
              </span>
            </div>
          </div>
        </div>

        {/* ACT 1 OVERLAY: Floating SMS 2FA Banner at top of phone */}
        <div className="stage-phone-sms" data-android-sms aria-hidden>
          <div className="stage-phone-sms-head">
            <MessageSquare size={11} strokeWidth={2} color="#F97316" />
            <span>{copy.act1.smsIssuer}</span>
          </div>
          <div className="stage-phone-sms-body">
            <span>{copy.act1.smsBody.replace(SHOWCASE_CONSTANTS.twoFaCodeFormatted, "")}</span>
            <strong className="mono-data">{SHOWCASE_CONSTANTS.twoFaCodeFormatted}</strong>
          </div>
        </div>

        {/* ACT 2 OVERLAY: Incoming File Transfer Banner */}
        <div className="stage-phone-transfer" data-android-transfer aria-hidden>
          <div className="stage-phone-transfer-top">
            <FileText size={13} strokeWidth={1.75} color="#F97316" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="stage-phone-transfer-name">{copy.act2.fileName}</div>
              <div className="mono-data stage-phone-transfer-size">{copy.act2.fileSize}</div>
            </div>
            <span ref={androidPctRef} className="mono-data stage-phone-transfer-pct">0%</span>
          </div>
          <div className="stage-bar-track">
            <div className="stage-bar-fill" data-android-progress />
          </div>
          <div className="stage-phone-saved" data-android-saved>
            <Check size={11} strokeWidth={2.4} color="#10B981" />
            <span>{copy.act2.savedTo}</span>
          </div>
        </div>

        {/* ACT 4 OVERLAY: Mini Sheet "Share with VaultLAN" */}
        <div className="stage-phone-share" data-android-share aria-hidden>
          <div className="stage-phone-share-handle" />
          <div className="stage-phone-share-head">
            <Share2 size={12} strokeWidth={1.75} color="#F97316" />
            <span>{copy.act4.shareTitle}</span>
          </div>
          <div className="stage-phone-share-url mono-data">{copy.act4.shareUrl}</div>
          <div className="stage-phone-share-btn" data-android-share-btn>
            <Send size={11} strokeWidth={2} />
            <span>{copy.act4.shareAction}</span>
          </div>
        </div>
      </div>

      {/* Custom Android VaultBottomBar */}
      <div className="stage-phone-bottombar" aria-hidden>
        <div className="stage-bottom-tab active">
          <span className="stage-bottom-indicator" />
          <Link2 size={12} strokeWidth={1.75} />
          <span>{copy.androidNav.connection}</span>
        </div>
        <div className="stage-bottom-tab">
          <Command size={12} strokeWidth={1.75} />
          <span>{copy.androidNav.shortcuts}</span>
        </div>
        <div className="stage-bottom-tab">
          <BookOpen size={12} strokeWidth={1.75} />
          <span>{copy.androidNav.docs}</span>
        </div>
        <div className="stage-bottom-tab">
          <Settings2 size={12} strokeWidth={1.75} />
          <span>{copy.androidNav.settings}</span>
        </div>
      </div>
    </div>
  );
}
