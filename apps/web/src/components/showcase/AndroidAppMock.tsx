"use client";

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
  SkipBack,
  SkipForward,
  Volume2,
  Wifi,
} from "lucide-react";
import { VaultShieldMark } from "@/components/ui/VaultShieldMark";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseActIndex, type ShowcaseCopy } from "./showcase-data";

export function AndroidAppMock({
  copy,
  activeAct,
  showSmsBanner,
  transferStage,
  transferPct,
  isPlaying,
  slidePressed,
  isFlashlightOn,
  volumePct,
  scanSweeping,
  scanSent,
}: {
  copy: ShowcaseCopy;
  activeAct: ShowcaseActIndex;
  showSmsBanner: boolean;
  transferStage: "idle" | "dropping" | "active" | "done";
  transferPct: number;
  isPlaying: boolean;
  slidePressed: boolean;
  isFlashlightOn: boolean;
  volumePct: number;
  scanSweeping: boolean;
  scanSent: boolean;
}) {
  const onShortcutsTab = activeAct === 2 || activeAct === 3;
  const showTransferBanner = activeAct === 1 && (transferStage === "active" || transferStage === "done");
  const transferDone = transferStage === "done";

  return (
    <div className="stage-phone-frame">
      {/* Minimalist Phone Status Bar */}
      <div className="stage-phone-statusbar" aria-hidden="true">
        <span className="mono-data">9:41</span>
        <span className="stage-phone-camera-dot" />
        <span className="stage-phone-status-icons">
          {isFlashlightOn && <Flashlight size={10} strokeWidth={2} className="stage-icon-accent" />}
          <Wifi size={10} strokeWidth={2} />
          <span className="mono-data">{SHOWCASE_CONSTANTS.batteryPct}</span>
        </span>
      </div>

      {/* Android Screen Content — matches apps/android VaultLanApp.kt */}
      <div className="stage-phone-screen">
        {/* BrandHeader */}
        <div className="stage-phone-brandbar">
          <div className="stage-phone-brand-left">
            <span className="stage-shield-box sm" aria-hidden="true">
              <VaultShieldMark size={11} />
            </span>
            <span className="stage-phone-brand-text">{site.name}</span>
          </div>
          <span className="stage-connected-chip sm">
            <span className="status-led" aria-hidden="true" />
            {copy.desktopDevice}
          </span>
        </div>

        {/* Synchronized Android Views */}
        <div className="stage-phone-views">
          {/* VIEW 0 & 1 (ACT 1 & ACT 2): ConnectionScreen + MediaCard */}
          <div
            className="stage-phone-view"
            data-active={!onShortcutsTab}
            aria-hidden={onShortcutsTab}
          >
            {/* Clean Borderless Active Session Header (ConnectionScreen.kt:209) */}
            <div className="stage-phone-session">
              <div className="stage-phone-eyebrow">{copy.activeSession}</div>
              <div className="stage-phone-pc-name">{copy.desktopDevice}</div>
              <div className="stage-phone-session-meta">
                <span className="stage-connected-chip sm">
                  <span className="status-led" aria-hidden="true" />
                  {copy.encryptedBadge}
                </span>
                <span className="mono-data stage-phone-latency">{SHOWCASE_CONSTANTS.latencyMs}</span>
              </div>
            </div>

            {/* Clean Native MediaCard (PhaseThree.kt:611) */}
            <div className="stage-phone-media">
              <div className="stage-phone-eyebrow">{copy.act3.playerSection}</div>
              <div className="stage-phone-media-card">
                <div className="stage-phone-media-head">
                  <span className="stage-music-badge sm" aria-hidden="true">
                    <Music size={12} strokeWidth={1.75} />
                  </span>
                  <div className="stage-phone-track-copy">
                    <div className="stage-phone-track-title">{copy.act3.trackTitle}</div>
                    <div className="stage-phone-track-sub">{copy.act3.trackArtist}</div>
                  </div>
                </div>

                <div className="stage-phone-transport" aria-hidden="true">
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

          {/* VIEW 2 (ACT 3): Contextual Shortcuts + Compact MediaCard (PhaseThree.kt:905) */}
          <div
            className="stage-phone-view"
            data-active={activeAct === 2}
            aria-hidden={activeAct !== 2}
          >
            <div className="stage-phone-seg" aria-hidden="true">
              <span className="active">{copy.androidSegment.shortcuts}</span>
              <span>{copy.androidSegment.tools}</span>
            </div>

            {/* Contextual Presentation Card (asymmetric 35% / 65% buttons) */}
            <div className="stage-phone-context">
              <div className="stage-phone-context-top">
                <Presentation size={11} strokeWidth={1.8} className="stage-icon-accent" aria-hidden="true" />
                <span>{copy.act3.contextLabel}</span>
                <strong>{copy.act3.contextApp}</strong>
              </div>
              <div className="stage-phone-slide-pair">
                <span className="stage-slide-sec" aria-hidden="true">
                  <ArrowLeft size={12} strokeWidth={2} />
                </span>
                <span
                  className={slidePressed ? "stage-slide-pri pressed" : "stage-slide-pri"}
                  aria-hidden="true"
                >
                  <span>{copy.act3.nextSlide}</span>
                  <ArrowRight size={12} strokeWidth={2.2} />
                </span>
              </div>
            </div>

            {/* Compact PC Media Player with VaultVolumeSlider */}
            <div className="stage-phone-media-card compact">
              <div className="stage-phone-transport" aria-hidden="true">
                <span className="stage-transport-ghost">
                  <SkipBack size={12} strokeWidth={1.75} />
                </span>
                <span className="stage-transport-primary sm">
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
                <Volume2 size={12} strokeWidth={1.75} className="stage-icon-muted" aria-hidden="true" />
                <div className="stage-slider-track" aria-hidden="true">
                  <div
                    className="stage-slider-fill"
                    style={{ transform: `scaleX(${volumePct / 100})` }}
                  />
                  <div
                    className="stage-slider-thumb-rail"
                    style={{ transform: `translateX(${volumePct}%)` }}
                  >
                    <span className="stage-slider-thumb" />
                  </div>
                </div>
                <span className="mono-data stage-phone-vol-val">{`${volumePct}%`}</span>
              </div>
            </div>

            {/* Subtle Phone Hardware Status Pill (Flashlight toggled from PC) */}
            <div
              className={isFlashlightOn ? "stage-phone-torch-pill active" : "stage-phone-torch-pill"}
              aria-hidden="true"
            >
              <Flashlight size={11} strokeWidth={2} />
              <span>
                {copy.act3.flashlightLabel}:{" "}
                {isFlashlightOn ? copy.act3.flashlightOn : copy.act3.flashlightOff}
              </span>
            </div>
          </div>

          {/* VIEW 3 (ACT 4): Tools -> ScannerToolScreen */}
          <div
            className="stage-phone-view"
            data-active={activeAct === 3}
            aria-hidden={activeAct !== 3}
          >
            <div className="stage-phone-seg" aria-hidden="true">
              <span>{copy.androidSegment.shortcuts}</span>
              <span className="active">{copy.androidSegment.tools}</span>
            </div>

            <div className="stage-phone-scanner">
              <div className="stage-phone-scanner-head">
                <ScanLine size={12} strokeWidth={1.85} className="stage-icon-accent" aria-hidden="true" />
                <span>{copy.act4.phoneScannerTitle}</span>
              </div>

              <div className="stage-scanner-frame" aria-hidden="true">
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
                <span className="stage-scanner-sweep" data-sweeping={scanSweeping} />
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

        {/* ACT 1 OVERLAY: Subtle SMS 2FA Banner */}
        <div
          className="stage-phone-sms"
          data-visible={activeAct === 0 && showSmsBanner}
          aria-hidden="true"
        >
          <div className="stage-phone-sms-head">
            <MessageSquare size={11} strokeWidth={2} className="stage-icon-accent" />
            <span>{copy.act1.smsIssuer}</span>
          </div>
          <div className="stage-phone-sms-body">
            <span>{copy.act1.smsBody.replace(SHOWCASE_CONSTANTS.twoFaCodeFormatted, "")}</span>
            <strong className="mono-data">{SHOWCASE_CONSTANTS.twoFaCodeFormatted}</strong>
          </div>
        </div>

        {/* ACT 2 OVERLAY: Real GlobalTransferBanner docked above VaultBottomBar */}
        <div
          className={`stage-phone-transfer ${transferDone ? "done" : ""}`}
          data-visible={showTransferBanner}
          aria-hidden="true"
        >
          <div className="stage-phone-transfer-top">
            {transferDone ? (
              <Check size={13} strokeWidth={2.2} className="stage-icon-connected" />
            ) : (
              <FileText size={13} strokeWidth={1.75} className="stage-icon-accent" />
            )}
            <div className="stage-phone-track-copy">
              <div className="stage-phone-transfer-name">{copy.act2.fileName}</div>
              <div className="mono-data stage-phone-transfer-size">{copy.act2.fileSize}</div>
            </div>
            <span className={`mono-data stage-phone-transfer-pct ${transferDone ? "done" : ""}`}>
              {`${transferPct}%`}
            </span>
          </div>
          <div className="stage-bar-track">
            <div
              className={`stage-bar-fill ${transferDone ? "done" : ""}`}
              style={{ transform: `scaleX(${transferPct / 100})` }}
            />
          </div>
          <div className="stage-phone-saved" data-visible={transferDone}>
            <Check size={11} strokeWidth={2.4} className="stage-icon-connected" />
            <span>{copy.act2.savedTo}</span>
          </div>
        </div>
      </div>

      {/* Custom Android 4-Tab VaultBottomBar */}
      <div className="stage-phone-bottombar" aria-hidden="true">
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
