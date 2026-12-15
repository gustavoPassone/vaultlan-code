"use client";

import type { RefObject } from "react";
import {
  BellRing,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileText,
  FileUp,
  Flashlight,
  LayoutDashboard,
  Link2,
  MessageSquare,
  Minus,
  Newspaper,
  Presentation,
  ScanLine,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Square,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseActIndex, type ShowcaseCopy } from "./showcase-data";

export function DesktopAppMock({
  copy,
  activeAct,
  isCopied,
  isChatExpanded,
  isFlashlightOn,
  slideAdvanced,
  onCopyClick,
  desktopPctRef,
  titlebarPctRef,
  desktopVolRef,
}: {
  copy: ShowcaseCopy;
  activeAct: ShowcaseActIndex;
  isCopied: boolean;
  isChatExpanded: boolean;
  isFlashlightOn: boolean;
  slideAdvanced: boolean;
  onCopyClick: () => void;
  desktopPctRef: RefObject<HTMLSpanElement | null>;
  titlebarPctRef: RefObject<HTMLSpanElement | null>;
  desktopVolRef: RefObject<HTMLSpanElement | null>;
}) {
  const navGroups = [
    {
      label: copy.navGroups.connection,
      items: [
        { key: "dashboard", label: copy.nav.dashboard, Icon: LayoutDashboard, active: activeAct === 1 },
        { key: "pairing", label: copy.nav.pairing, Icon: Link2, active: false },
      ],
    },
    {
      label: copy.navGroups.activity,
      items: [
        { key: "notifications", label: copy.nav.notifications, Icon: BellRing, active: activeAct === 0 },
        { key: "shortcuts", label: copy.nav.shortcuts, Icon: SlidersHorizontal, active: activeAct === 2 },
        { key: "tools", label: copy.nav.tools, Icon: Wrench, active: activeAct === 3 },
      ],
    },
    {
      label: copy.navGroups.system,
      items: [
        { key: "docs", label: copy.nav.docs, Icon: BookOpen, active: false },
        { key: "blog", label: copy.nav.blog, Icon: Newspaper, active: false },
        { key: "settings", label: copy.nav.settings, Icon: Settings2, active: false },
      ],
    },
  ] as const;

  return (
    <div className="stage-desktop-window" data-parallax-desktop>
      {/* Seamless Custom Brand TitleBar with live 2px transfer hairline */}
      <div className="stage-titlebar">
        <div className="stage-titlebar-left">
          <span className="stage-shield-box" aria-hidden>
            <ShieldCheck size={13} strokeWidth={2} />
          </span>
          <span className="stage-brand-name">{site.name}</span>

          {/* Live Transfer Progress Pill in TitleBar (Act 2) */}
          <span className="stage-titlebar-transfer" data-titlebar-transfer aria-hidden>
            <FileUp size={11} strokeWidth={2} />
            <span className="stage-titlebar-transfer-name">{copy.act2.fileName}</span>
            <span ref={titlebarPctRef} className="mono-data">0%</span>
          </span>
        </div>

        <div className="stage-win-controls" aria-hidden>
          <span><Minus size={11} strokeWidth={1.75} /></span>
          <span><Square size={9} strokeWidth={1.75} /></span>
          <span><X size={11} strokeWidth={1.75} /></span>
        </div>

        {/* Ultra-thin 2px Vault Orange TitleBar Transfer Progress Bar */}
        <span className="stage-titlebar-progress" data-titlebar-progress aria-hidden />
      </div>

      {/* Seamless Chrome Body: Grouped 8-item Sidebar + Recessed Workspace */}
      <div className="stage-desktop-body">
        <aside className="stage-sidebar" aria-hidden>
          <div className="stage-sidebar-groups">
            {navGroups.map((group) => (
              <div key={group.label} className="stage-sidebar-group">
                <div className="stage-sidebar-group-label">{group.label}</div>
                <div className="stage-sidebar-nav">
                  {group.items.map(({ key, label, Icon, active }) => (
                    <div key={key} className={active ? "stage-nav-item active" : "stage-nav-item"}>
                      <Icon size={12} strokeWidth={1.75} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="stage-sidebar-footer">
            <span className="status-led" />
            <span className="mono-data">{copy.phoneDevice}</span>
          </div>
        </aside>

        {/* Recessed Workspace Canvas with Synchronized Act Views */}
        <div className="stage-workspace">
          {/* ==========================================================
              VIEW 0 (ACT 1): Android-Style Notification Center + 2FA
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-desktop-view="0"
            aria-hidden={activeAct !== 0}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act1.sectionHeading}</span>
              <div className="stage-notif-filters" aria-hidden>
                <span className="stage-notif-chip active">{copy.act1.filterAll}</span>
                <span className="stage-notif-chip">{copy.act1.filter2fa}</span>
                <span className="stage-notif-chip">{copy.act1.chatApp}</span>
              </div>
            </div>

            <div className="stage-notif-stack">
              {/* Separated General Notification Card (Collapsed by default) */}
              <div className="stage-notif-item">
                <span className="stage-notif-icon" aria-hidden>
                  <ShoppingBag size={13} strokeWidth={1.75} />
                </span>
                <div className="stage-notif-body">
                  <div className="stage-notif-meta">
                    <span>{copy.act1.generalApp}</span>
                    <span>·</span>
                    <span className="mono-data">{copy.act1.generalTime}</span>
                  </div>
                  <div className="stage-notif-title">{copy.act1.generalTitle}</div>
                  <div className="stage-notif-preview">{copy.act1.generalPreview}</div>
                </div>
                <ChevronDown size={13} strokeWidth={1.8} className="stage-notif-chev" aria-hidden />
              </div>

              {/* Separated Messaging Card that expands smoothly in Act 1 */}
              <div className={isChatExpanded ? "stage-notif-item chat expanded" : "stage-notif-item chat"}>
                <div className="stage-notif-item-row">
                  <span className="stage-notif-icon accent" aria-hidden>
                    <MessageSquare size={13} strokeWidth={1.75} />
                  </span>
                  <div className="stage-notif-body">
                    <div className="stage-notif-meta">
                      <span>{copy.act1.chatApp}</span>
                      <span className="stage-notif-count mono-data">{copy.act1.chatCount}</span>
                    </div>
                    <div className="stage-notif-title">{copy.act1.chatContact}</div>
                  </div>
                  <ChevronDown
                    size={13}
                    strokeWidth={1.8}
                    className={isChatExpanded ? "stage-notif-chev rotated" : "stage-notif-chev"}
                    aria-hidden
                  />
                </div>

                {/* Smoothly expanding conversation bubbles */}
                <div className="stage-notif-thread" data-desktop-chat-thread>
                  <div className="stage-chat-bubble incoming">
                    <span className="stage-chat-sender">{copy.act1.chatContact}</span>
                    <span>{copy.act1.chatMsg1}</span>
                  </div>
                  <div className="stage-chat-bubble self">
                    <span className="stage-chat-sender">{copy.act1.chatYou}</span>
                    <span>{copy.act1.chatMsg2}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Windows Native 2FA Toast with live interactive Copy button */}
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
          </div>

          {/* ==========================================================
              VIEW 1 (ACT 2): Dashboard Telemetry + DropZone Transfer
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-desktop-view="1"
            aria-hidden={activeAct !== 1}
          >
            <div className="stage-device-strip">
              <div className="stage-device-head">
                <div className="stage-device-identity">
                  <Smartphone size={14} strokeWidth={1.75} color="#F97316" aria-hidden />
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

            <div className="stage-dropzone" data-desktop-dropzone>
              <span className="stage-dropzone-ring" data-desktop-dropzone-ring aria-hidden />
              <div className="stage-dropzone-head">
                <FileUp size={15} strokeWidth={1.75} color="#F97316" aria-hidden />
                <div>
                  <div className="stage-dropzone-title">{copy.dropZoneTitle}</div>
                  <div className="stage-dropzone-sub">{copy.dropZoneSub}</div>
                </div>
              </div>

              <div className="stage-file-chip" data-desktop-file-chip>
                <FileText size={13} strokeWidth={1.75} color="#F97316" aria-hidden />
                <span className="stage-file-chip-name">{copy.act2.fileName}</span>
                <span className="mono-data stage-file-chip-size">{copy.act2.fileSize}</span>
              </div>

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
          </div>

          {/* ==========================================================
              VIEW 2 (ACT 3): Bidirectional Control (PC <-> Phone)
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-desktop-view="2"
            aria-hidden={activeAct !== 2}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act3.desktopPanelTitle}</span>
              <span className="stage-connected-chip sm">
                <span className="status-led" aria-hidden />
                {copy.phoneDevice}
              </span>
            </div>

            {/* PC controlling Phone Sound Profile + Flashlight */}
            <div className="stage-bidir-panel">
              <div className="stage-ringer-bar" aria-hidden>
                <span>{copy.act3.ringerNormal}</span>
                <span className="active">{copy.act3.ringerVibrate}</span>
                <span>{copy.act3.ringerSilent}</span>
              </div>

              <div className="stage-bidir-row">
                <div className="stage-bidir-row-label">
                  <Flashlight size={13} strokeWidth={1.75} color={isFlashlightOn ? "#F97316" : "#9CA3AF"} aria-hidden />
                  <span>{copy.act3.flashlightLabel}</span>
                </div>
                <div className="stage-bidir-row-right">
                  <span className="mono-data stage-bidir-state">
                    {isFlashlightOn ? copy.act3.flashlightOn : copy.act3.flashlightOff}
                  </span>
                  <span
                    className={isFlashlightOn ? "stage-mini-switch on" : "stage-mini-switch"}
                    data-desktop-torch-switch
                    aria-hidden
                  >
                    <span className="stage-mini-switch-thumb" />
                  </span>
                </div>
              </div>
            </div>

            {/* Live PC Response HUD: Slide advanced + Volume synced from Phone */}
            <div className="stage-bidir-hud-grid">
              <div className="stage-bidir-hud-card" data-desktop-slide-hud>
                <div className="stage-bidir-hud-head">
                  <Presentation size={13} strokeWidth={1.75} color="#F97316" aria-hidden />
                  <span>{copy.act3.contextApp}</span>
                </div>
                <div className="mono-data stage-bidir-slide-num">
                  {slideAdvanced ? copy.act3.slideCounterAfter : copy.act3.slideCounterBefore}
                </div>
              </div>

              <div className="stage-bidir-hud-card" data-desktop-volume-hud>
                <div className="stage-bidir-hud-head">
                  <Volume2 size={13} strokeWidth={1.75} color="#F97316" aria-hidden />
                  <span>{copy.act3.winVolume}</span>
                  <span ref={desktopVolRef} className="mono-data stage-bidir-vol-val">
                    {`${SHOWCASE_CONSTANTS.volumeStart}%`}
                  </span>
                </div>
                <div className="stage-bar-track">
                  <div className="stage-bar-fill" data-desktop-vol-fill />
                </div>
              </div>
            </div>
          </div>

          {/* ==========================================================
              VIEW 3 (ACT 4): Specialist Tools — Scanner -> Ctrl+V
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-desktop-view="3"
            aria-hidden={activeAct !== 3}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act4.scannerHeading}</span>
              <span className="stage-mode-pill">{copy.act4.modeDocument}</span>
            </div>

            <div className="stage-scan-stage" data-desktop-scan-card>
              <div className="stage-scan-sheet">
                <div className="stage-scan-sheet-head">
                  <ScanLine size={14} strokeWidth={1.75} color="#F97316" aria-hidden />
                  <span>{copy.act4.docTitle}</span>
                </div>
                <div className="stage-scan-lines" aria-hidden>
                  <span style={{ width: "86%" }} />
                  <span style={{ width: "72%" }} />
                  <span style={{ width: "92%" }} />
                  <span style={{ width: "58%" }} />
                </div>
              </div>

              <div className="stage-scan-ready" data-desktop-scan-ready>
                <div className="stage-scan-ready-pill">
                  <ClipboardCheck size={13} strokeWidth={2} aria-hidden />
                  <span>{copy.act4.readyCtrlV}</span>
                </div>
                <span className="mono-data stage-scan-meta">{copy.act4.docMeta}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
