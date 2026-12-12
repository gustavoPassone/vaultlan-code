"use client";

import type { RefObject } from "react";
import {
  BellRing,
  BookOpen,
  Check,
  Copy,
  FileText,
  FileUp,
  Globe,
  LayoutDashboard,
  Link2,
  Minus,
  Music,
  Newspaper,
  Settings2,
  ShieldCheck,
  Smartphone,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseActIndex, type ShowcaseCopy } from "./showcase-data";

export function DesktopAppMock({
  copy,
  activeAct,
  isCopied,
  isPlaying,
  onCopyClick,
  desktopPctRef,
  desktopVolRef,
}: {
  copy: ShowcaseCopy;
  activeAct: ShowcaseActIndex;
  isCopied: boolean;
  isPlaying: boolean;
  onCopyClick: () => void;
  desktopPctRef: RefObject<HTMLSpanElement | null>;
  desktopVolRef: RefObject<HTMLSpanElement | null>;
}) {
  const navItems = [
    { key: "dashboard", label: copy.nav.dashboard, Icon: LayoutDashboard, active: activeAct !== 0 },
    { key: "pairing", label: copy.nav.pairing, Icon: Link2, active: false },
    { key: "notifications", label: copy.nav.notifications, Icon: BellRing, active: activeAct === 0 },
    { key: "docs", label: copy.nav.docs, Icon: BookOpen, active: false },
    { key: "blog", label: copy.nav.blog, Icon: Newspaper, active: false },
    { key: "settings", label: copy.nav.settings, Icon: Settings2, active: false },
  ] as const;

  return (
    <div className="stage-desktop-window" data-parallax-desktop>
      {/* Seamless Custom Brand TitleBar */}
      <div className="stage-titlebar">
        <div className="stage-titlebar-left">
          <span className="stage-shield-box" aria-hidden>
            <ShieldCheck size={13} strokeWidth={2} />
          </span>
          <span className="stage-brand-name">{site.name}</span>
          <span className="stage-titlebar-pill">
            <span className="status-led" aria-hidden />
            <span>{copy.connectedToPhone}</span>
          </span>
        </div>
        <div className="stage-win-controls" aria-hidden>
          <span><Minus size={11} strokeWidth={1.75} /></span>
          <span><Square size={9} strokeWidth={1.75} /></span>
          <span><X size={11} strokeWidth={1.75} /></span>
        </div>
      </div>

      {/* Seamless Chrome Body: Left Sidebar + Recessed Workspace */}
      <div className="stage-desktop-body">
        <aside className="stage-sidebar" aria-hidden>
          <div className="stage-sidebar-nav">
            {navItems.map(({ key, label, Icon, active }) => (
              <div key={key} className={active ? "stage-nav-item active" : "stage-nav-item"}>
                <Icon size={13} strokeWidth={1.75} />
                <span>{label}</span>
              </div>
            ))}
          </div>
          <div className="stage-sidebar-footer">
            <span className="status-led" />
            <span className="mono-data">{SHOWCASE_CONSTANTS.localIp}</span>
          </div>
        </aside>

        {/* Recessed Workspace Canvas */}
        <div className="stage-workspace">
          {/* Unified Connected Device Surface + Telemetry Strip */}
          <div className="stage-device-strip">
            <div className="stage-device-head">
              <div className="stage-device-identity">
                <Smartphone size={15} strokeWidth={1.75} color="#F97316" aria-hidden />
                <span className="stage-device-title">{copy.phoneDevice}</span>
                <span className="mono-data stage-device-ip">{SHOWCASE_CONSTANTS.localIp}</span>
              </div>
              <span className="stage-connected-chip">
                <span className="status-led" aria-hidden />
                {copy.connectedStatus}
              </span>
            </div>
            <dl className="stage-telemetry-strip">
              <div>
                <dd className="mono-data">{SHOWCASE_CONSTANTS.batteryPct}</dd>
                <dt>{copy.telemetry.batteryLabel}</dt>
              </div>
              <div>
                <dd className="mono-data">{copy.telemetry.storageValue}</dd>
                <dt>{copy.telemetry.storageLabel}</dt>
              </div>
              <div>
                <dd className="mono-data">{SHOWCASE_CONSTANTS.latencyMs}</dd>
                <dt>{copy.telemetry.lanLabel}</dt>
              </div>
            </dl>
          </div>

          {/* 2-Column Workspace Grid: DropZone + Windows Activity */}
          <div className="stage-workspace-bento">
            {/* Direct Surface DropZone (Act 2 target) */}
            <div className="stage-dropzone" data-desktop-dropzone>
              <span className="stage-dropzone-ring" data-desktop-dropzone-ring aria-hidden />
              <div className="stage-dropzone-head">
                <FileUp size={15} strokeWidth={1.75} color="#F97316" aria-hidden />
                <div>
                  <div className="stage-dropzone-title">{copy.dropZoneTitle}</div>
                  <div className="stage-dropzone-sub">{copy.dropZoneSub}</div>
                </div>
              </div>

              {/* Animated File Chip gliding into DropZone in Act 2 */}
              <div className="stage-file-chip" data-desktop-file-chip>
                <FileText size={13} strokeWidth={1.75} color="#F97316" aria-hidden />
                <span className="stage-file-chip-name">{copy.act2.fileName}</span>
                <span className="mono-data stage-file-chip-size">{copy.act2.fileSize}</span>
              </div>

              {/* Synced Transfer Progress Bar */}
              <div className="stage-transfer-row" data-desktop-transfer-row>
                <div className="stage-transfer-meta">
                  <span className="mono-data" style={{ color: "#FB923C" }}>{copy.act2.fileSpeed}</span>
                  <span ref={desktopPctRef} className="mono-data" style={{ color: "#F4F4F6" }}>0%</span>
                </div>
                <div className="stage-bar-track">
                  <div className="stage-bar-fill" data-desktop-progress />
                </div>
              </div>
            </div>

            {/* Compact Windows Activity / Media Card */}
            <div className="stage-activity-panel">
              <div className="stage-activity-eyebrow">{copy.activityTitle}</div>
              <div className="stage-activity-track">
                <span className="stage-music-badge" aria-hidden>
                  <Music size={14} strokeWidth={1.75} />
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="stage-activity-title">{copy.act3.trackTitle}</div>
                  <div className="stage-activity-sub">{copy.act3.trackArtist}</div>
                </div>
              </div>
              <div className="stage-activity-status-row">
                <span className="stage-playing-pill" data-desktop-playing-pill>
                  <span className={isPlaying ? "status-led" : "stage-idle-dot"} aria-hidden />
                  <span>{isPlaying ? copy.act3.playing : copy.act3.paused}</span>
                </span>
                <span className="mono-data stage-activity-speed">{SHOWCASE_CONSTANTS.latencyMs}</span>
              </div>
            </div>
          </div>

          {/* ACT 1 OVERLAY: Windows Native 2FA Toast with live interactive Copy button */}
          <div className="stage-win-toast" data-desktop-toast-2fa>
            <div className="stage-win-toast-top">
              <span className="stage-win-toast-title">
                <ShieldCheck size={13} strokeWidth={1.75} color="#F97316" aria-hidden />
                {copy.act1.toastTitle}
              </span>
              <span className="stage-ctrlc-pill">{copy.act1.ctrlCSafe}</span>
            </div>
            <div className="stage-win-toast-body">
              <span className="mono-data stage-2fa-code">{SHOWCASE_CONSTANTS.twoFaCodeRaw}</span>
              <button
                type="button"
                className={isCopied ? "stage-copy-btn copied" : "stage-copy-btn"}
                data-desktop-copy-btn
                onClick={onCopyClick}
              >
                {isCopied ? (
                  <Check size={12} strokeWidth={2.2} aria-hidden />
                ) : (
                  <Copy size={12} strokeWidth={1.75} aria-hidden />
                )}
                <span>{isCopied ? copy.act1.copiedBtn : copy.act1.copyBtn}</span>
              </button>
            </div>
          </div>

          {/* ACT 3 OVERLAY: Compact Windows Volume HUD */}
          <div className="stage-win-vol-hud" data-desktop-volume-hud aria-hidden>
            <div className="stage-win-vol-head">
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                <Volume2 size={13} strokeWidth={1.75} color="#F97316" />
                <span>{copy.act3.winVolume}</span>
              </span>
              <span ref={desktopVolRef} className="mono-data" style={{ color: "#F4F4F6", fontWeight: 600 }}>
                {`${SHOWCASE_CONSTANTS.volumeStart}%`}
              </span>
            </div>
            <div className="stage-bar-track">
              <div className="stage-bar-fill" data-desktop-vol-fill />
            </div>
          </div>

          {/* ACT 4 OVERLAY: Windows Browser Opened Link Notification */}
          <div className="stage-win-toast stage-win-link-toast" data-desktop-link-toast aria-hidden>
            <div className="stage-win-toast-top">
              <span className="stage-win-toast-title">
                <Globe size={13} strokeWidth={1.75} color="#F97316" />
                {copy.act4.openedTitle}
              </span>
            </div>
            <div className="stage-link-url mono-data">{copy.act4.shareUrl}</div>
            <div className="stage-link-meta">
              <span className="status-led" />
              <span>{copy.act4.openedMeta}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
