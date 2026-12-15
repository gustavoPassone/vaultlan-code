"use client";

import type { RefObject } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Command,
  FileText,
  Flashlight,
  Link2,
  MessageSquare,
  Music,
  Pause,
  Play,
  Presentation,
  ScanLine,
  Settings2,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Volume2,
  Wifi,
} from "lucide-react";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseActIndex, type ShowcaseCopy } from "./showcase-data";

export function AndroidAppMock({
  copy,
  activeAct,
  isPlaying,
  isFlashlightOn,
  scanSent,
  androidPctRef,
  androidVolRef,
}: {
  copy: ShowcaseCopy;
  activeAct: ShowcaseActIndex;
  isPlaying: boolean;
  isFlashlightOn: boolean;
  scanSent: boolean;
  androidPctRef: RefObject<HTMLSpanElement | null>;
  androidVolRef: RefObject<HTMLSpanElement | null>;
}) {
  const onShortcutsTab = activeAct === 2 || activeAct === 3;

  return (
    <div className="stage-phone-frame" data-parallax-android>
      {/* Minimalist Phone Status Bar */}
      <div className="stage-phone-statusbar" aria-hidden>
        <span className="mono-data">9:41</span>
        <span className="stage-phone-camera-dot" />
        <span className="stage-phone-status-icons">
          {isFlashlightOn && <Flashlight size={10} strokeWidth={2.2} color="#F97316" />}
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

        {/* Synchronized Android Views */}
        <div className="stage-phone-views">
          {/* ==========================================================
              PHONE VIEW 0 & 1 (ACT 1 & ACT 2): Connection + Session
             ========================================================== */}
          <div
            className="stage-phone-view"
            data-android-view="connection"
            aria-hidden={onShortcutsTab}
          >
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

            {/* Clean PC Media Player with single mute/volume control */}
            <div className="stage-phone-media">
              <div className="stage-phone-eyebrow">{copy.act3.playerSection}</div>
              <div className="stage-phone-media-card">
                <div className="stage-phone-media-head">
                  <span className="stage-music-badge sm" aria-hidden>
                    <Music size={12} strokeWidth={1.75} />
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="stage-phone-track-title">{copy.act3.trackTitle}</div>
                    <div className="stage-phone-track-sub">{copy.act3.trackArtist}</div>
                  </div>
                </div>

                <div className="stage-phone-transport" aria-hidden>
                  <span className="stage-transport-ghost">
                    <SkipBack size={12} strokeWidth={1.75} />
                  </span>
                  <span className="stage-transport-primary">
                    <Play size={12} strokeWidth={2.2} fill="currentColor" />
                  </span>
                  <span className="stage-transport-ghost">
                    <SkipForward size={12} strokeWidth={1.75} />
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ==========================================================
              PHONE VIEW 2 (ACT 3): Contextual Shortcuts + Clean Media
             ========================================================== */}
          <div
            className="stage-phone-view"
            data-android-view="shortcuts"
            aria-hidden={activeAct !== 2}
          >
            <div className="stage-phone-seg" aria-hidden>
              <span className="active">{copy.androidSegment.shortcuts}</span>
              <span>{copy.androidSegment.tools}</span>
            </div>

            {/* Contextual Presentation Module */}
            <div className="stage-phone-context">
              <div className="stage-phone-context-top">
                <Presentation size={11} strokeWidth={1.8} color="#F97316" aria-hidden />
                <span>{copy.act3.contextLabel}</span>
                <strong>{copy.act3.contextApp}</strong>
              </div>
              <div className="stage-phone-slide-pair">
                <span className="stage-slide-sec" aria-hidden>
                  <ArrowLeft size={12} strokeWidth={2} />
                </span>
                <span className="stage-slide-pri" data-android-slide-next>
                  <span>{copy.act3.nextSlide}</span>
                  <ArrowRight size={12} strokeWidth={2.2} />
                </span>
              </div>
            </div>

            {/* Clean PC Media Player with animated VaultVolumeSlider */}
            <div className="stage-phone-media-card compact">
              <div className="stage-phone-transport" aria-hidden>
                <span className="stage-transport-ghost">
                  <SkipBack size={12} strokeWidth={1.75} />
                </span>
                <span className="stage-transport-primary sm" data-android-play-btn>
                  {isPlaying ? (
                    <Pause size={12} strokeWidth={2.2} fill="currentColor" />
                  ) : (
                    <Play size={12} strokeWidth={2.2} fill="currentColor" />
                  )}
                </span>
                <span className="stage-transport-ghost">
                  <SkipForward size={12} strokeWidth={1.75} />
                </span>
              </div>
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

            {/* Live Phone Hardware Reaction Badge (Flashlight toggled from PC) */}
            <div
              className={isFlashlightOn ? "stage-phone-torch-pill active" : "stage-phone-torch-pill"}
              data-android-torch-badge
              aria-hidden
            >
              <Flashlight size={11} strokeWidth={2} />
              <span>
                {copy.act3.flashlightLabel}: {isFlashlightOn ? copy.act3.flashlightOn : copy.act3.flashlightOff}
              </span>
            </div>
          </div>

          {/* ==========================================================
              PHONE VIEW 3 (ACT 4): Tools -> Document Scanner to PC
             ========================================================== */}
          <div
            className="stage-phone-view"
            data-android-view="tools"
            aria-hidden={activeAct !== 3}
          >
            <div className="stage-phone-seg" aria-hidden>
              <span>{copy.androidSegment.shortcuts}</span>
              <span className="active">{copy.androidSegment.tools}</span>
            </div>

            <div className="stage-phone-scanner">
              <div className="stage-phone-scanner-head">
                <ScanLine size={12} strokeWidth={1.85} color="#F97316" aria-hidden />
                <span>{copy.act4.phoneScannerTitle}</span>
              </div>

              <div className="stage-scanner-frame" aria-hidden>
                <span className="stage-scanner-corner tl" />
                <span className="stage-scanner-corner tr" />
                <span className="stage-scanner-corner bl" />
                <span className="stage-scanner-corner br" />
                <div className="stage-scanner-doc-lines">
                  <span style={{ width: "80%" }} />
                  <span style={{ width: "64%" }} />
                  <span style={{ width: "88%" }} />
                  <span style={{ width: "52%" }} />
                </div>
                <span className="stage-scanner-sweep" data-android-scan-sweep />
              </div>

              <div className="stage-phone-scanner-foot">
                <span className="stage-mode-pill sm">{copy.act4.phoneModeChip}</span>
                <span className={scanSent ? "stage-scanner-status sent" : "stage-scanner-status"}>
                  {scanSent ? <Check size={11} strokeWidth={2.4} /> : null}
                  <span>{scanSent ? copy.act4.phoneSent : copy.act4.phoneCapturing}</span>
                </span>
              </div>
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

        {/* ACT 2 OVERLAY: Discrete Global Transfer Banner above Bottom Bar */}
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
      </div>

      {/* Custom Android 4-Tab VaultBottomBar */}
      <div className="stage-phone-bottombar" aria-hidden>
        <div className={!onShortcutsTab ? "stage-bottom-tab active" : "stage-bottom-tab"}>
          {!onShortcutsTab && <span className="stage-bottom-indicator" />}
          <Link2 size={12} strokeWidth={1.75} />
          <span>{copy.androidNav.connection}</span>
        </div>
        <div className={onShortcutsTab ? "stage-bottom-tab active" : "stage-bottom-tab"}>
          {onShortcutsTab && <span className="stage-bottom-indicator" />}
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
