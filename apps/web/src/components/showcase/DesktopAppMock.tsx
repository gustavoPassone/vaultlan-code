"use client";

import {
  Activity,
  ArrowUpFromLine,
  Battery,
  BellRing,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Flashlight,
  HardDrive,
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
  Upload,
  Vibrate,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import { VaultShieldMark } from "@/components/ui/VaultShieldMark";
import { site } from "@/config/site";
import { SHOWCASE_CONSTANTS, type ShowcaseActIndex, type ShowcaseCopy } from "./showcase-data";

export function DesktopAppMock({
  copy,
  activeAct,
  showTwoFa,
  isCopied,
  isChatExpanded,
  transferStage,
  transferPct,
  ringerMode,
  isFlashlightOn,
  slideAdvanced,
  volumePct,
  scanReady,
  onCopyClick,
}: {
  copy: ShowcaseCopy;
  activeAct: ShowcaseActIndex;
  showTwoFa: boolean;
  isCopied: boolean;
  isChatExpanded: boolean;
  transferStage: "idle" | "dropping" | "active" | "done";
  transferPct: number;
  ringerMode: "normal" | "vibrate" | "silent";
  isFlashlightOn: boolean;
  slideAdvanced: boolean;
  volumePct: number;
  scanReady: boolean;
  onCopyClick: () => void;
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

  const showTitlebarTransfer = activeAct === 1 && (transferStage === "active" || transferStage === "done");
  const transferDone = transferStage === "done";

  return (
    <div className="stage-desktop-window">
      {/* Seamless Custom Brand TitleBar — matches apps/desktop/src/components/ui/TitleBar.tsx */}
      <div className="stage-titlebar">
        <div className="stage-titlebar-left">
          <span className="stage-shield-box" aria-hidden="true">
            <VaultShieldMark size={13} />
          </span>
          <span className="stage-brand-name">{site.name}</span>
        </div>

        <div className="stage-titlebar-right">
          {/* Right-aligned live transfer indicator pill (Act 2) */}
          <span
            className={`stage-titlebar-transfer ${transferDone ? "done" : ""}`}
            data-visible={showTitlebarTransfer}
            aria-hidden="true"
          >
            {transferDone ? (
              <Check size={11} strokeWidth={2.2} />
            ) : (
              <ArrowUpFromLine size={11} strokeWidth={2} />
            )}
            <span className="stage-titlebar-transfer-name">{copy.act2.fileName}</span>
            <span className="mono-data">{`${transferPct}%`}</span>
          </span>

          <div className="stage-win-controls" aria-hidden="true">
            <span><Minus size={11} strokeWidth={1.75} /></span>
            <span><Square size={9} strokeWidth={1.75} /></span>
            <span><X size={11} strokeWidth={1.75} /></span>
          </div>
        </div>

        {/* Ultra-thin 2px TitleBar Transfer Progress Hairline */}
        <span
          className={`stage-titlebar-progress ${transferDone ? "done" : ""}`}
          data-visible={showTitlebarTransfer}
          style={{ transform: `scaleX(${showTitlebarTransfer ? transferPct / 100 : 0})` }}
          aria-hidden="true"
        />
      </div>

      {/* Seamless Chrome Body: Grouped 8-item Sidebar + Recessed Rounded Workspace */}
      <div className="stage-desktop-body">
        <aside className="stage-sidebar" aria-hidden="true">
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

          {/* Real ConnectionIndicator footer behind single 1px hairline */}
          <div className="stage-sidebar-footer">
            <div className="stage-sidebar-footer-row">
              <span className="status-led" />
              <span className="stage-sidebar-device">{copy.phoneDevice}</span>
              <span className="mono-data stage-sidebar-latency">{SHOWCASE_CONSTANTS.latencyMs}</span>
            </div>
            <div className="stage-sidebar-footer-sub">
              <ShieldCheck size={10} strokeWidth={1.8} />
              <span>{copy.encryptedBadge}</span>
            </div>
          </div>
        </aside>

        {/* Recessed Workspace Canvas with Synchronized Act Views */}
        <div className="stage-workspace">
          {/* ==========================================================
              VIEW 0 (ACT 1): Notifications & TwoFaStrip (NotificationsScreen.tsx)
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-active={activeAct === 0}
            aria-hidden={activeAct !== 0}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act1.sectionHeading}</span>
              <div className="stage-notif-filters" aria-hidden="true">
                <span className="stage-notif-chip active">{copy.act1.filterAll}</span>
                <span className="stage-notif-chip">{copy.act1.filter2fa}</span>
                <span className="stage-notif-chip">{copy.act1.chatApp}</span>
              </div>
            </div>

            {/* Real inline TwoFaStrip docked at top of Notifications (never blocks chat!) */}
            <div className="stage-twofa-strip" data-visible={showTwoFa}>
              <div className="stage-twofa-strip-main">
                <div className="stage-twofa-strip-left">
                  <span className="stage-twofa-icon" aria-hidden="true">
                    <ShieldCheck size={14} strokeWidth={1.75} />
                  </span>
                  <div className="stage-twofa-copy">
                    <div className="stage-twofa-meta">
                      <span>{copy.act1.toastTitle}</span>
                      <span className="stage-ctrlc-pill">{copy.act1.ctrlCSafe}</span>
                    </div>
                    <div className="mono-data stage-2fa-code">
                      {SHOWCASE_CONSTANTS.twoFaCodeSpaced}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className={isCopied ? "stage-copy-btn copied" : "stage-copy-btn"}
                  tabIndex={activeAct === 0 && showTwoFa ? 0 : -1}
                  onClick={onCopyClick}
                >
                  {isCopied ? (
                    <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Copy size={12} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{isCopied ? copy.act1.copiedBtn : copy.act1.copyBtn}</span>
                </button>
              </div>

              <div className="stage-twofa-countdown" aria-hidden="true">
                <span
                  className="stage-twofa-countdown-fill"
                  style={{ transform: `scaleX(${showTwoFa ? (isCopied ? 0.58 : 0.84) : 1})` }}
                />
              </div>
            </div>

            {/* Separated Android-style Notification Cards */}
            <div className="stage-notif-stack">
              <div className="stage-notif-item">
                <span className="stage-notif-icon" aria-hidden="true">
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
                <span className="stage-notif-chev-btn" aria-hidden="true">
                  <ChevronDown size={12} strokeWidth={1.85} />
                </span>
              </div>

              <div className={isChatExpanded ? "stage-notif-item chat expanded" : "stage-notif-item chat"}>
                <div className="stage-notif-item-row">
                  <span className="stage-notif-icon accent" aria-hidden="true">
                    <MessageSquare size={13} strokeWidth={1.75} />
                  </span>
                  <div className="stage-notif-body">
                    <div className="stage-notif-meta">
                      <span>{copy.act1.chatApp}</span>
                      <span className="stage-notif-count mono-data">{copy.act1.chatCount}</span>
                    </div>
                    <div className="stage-notif-title">{copy.act1.chatContact}</div>
                  </div>
                  <span className="stage-notif-chev-btn" aria-hidden="true">
                    <ChevronDown
                      size={12}
                      strokeWidth={1.85}
                      className={isChatExpanded ? "stage-notif-chev rotated" : "stage-notif-chev"}
                    />
                  </span>
                </div>

                {/* Smooth CSS Grid-Row Expandable Thread (exact Desktop .vault-expand-grid pattern) */}
                <div className="stage-notif-expand" data-expanded={isChatExpanded}>
                  <div className="stage-notif-expand-inner">
                    <div className="stage-notif-thread">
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
              </div>
            </div>
          </div>

          {/* ==========================================================
              VIEW 1 (ACT 2): Dashboard Telemetry + Direct Surface Dropzone
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-active={activeAct === 1}
            aria-hidden={activeAct !== 1}
          >
            {/* Unified ConnectedDeviceHero InsetGroup (Screens.tsx) */}
            <div className="stage-device-strip">
              <div className="stage-device-head">
                <div className="stage-device-identity">
                  <span className="stage-device-badge" aria-hidden="true">
                    <Smartphone size={15} strokeWidth={1.75} />
                  </span>
                  <div className="stage-device-identity-copy">
                    <span className="stage-device-title">{copy.phoneDevice}</span>
                    <span className="mono-data stage-device-ip">
                      <span className="status-led" aria-hidden="true" />
                      <span>{SHOWCASE_CONSTANTS.localIp}</span>
                    </span>
                  </div>
                </div>
                <span className="stage-connected-chip">
                  <span className="status-led" aria-hidden="true" />
                  {copy.connectedStatus}
                </span>
              </div>

              <dl className="stage-telemetry-strip">
                <div>
                  <dt>
                    <Battery size={11} strokeWidth={1.75} aria-hidden="true" />
                    <span>{copy.telemetry.batteryLabel}</span>
                  </dt>
                  <dd className="mono-data">{SHOWCASE_CONSTANTS.batteryPct}</dd>
                </div>
                <div>
                  <dt>
                    <HardDrive size={11} strokeWidth={1.75} aria-hidden="true" />
                    <span>{copy.telemetry.storageLabel}</span>
                  </dt>
                  <dd className="mono-data">{copy.telemetry.storageValue}</dd>
                </div>
                <div>
                  <dt>
                    <Activity size={11} strokeWidth={1.75} aria-hidden="true" />
                    <span>{copy.telemetry.lanLabel}</span>
                  </dt>
                  <dd className="mono-data">{SHOWCASE_CONSTANTS.latencyMs}</dd>
                </div>
              </dl>
            </div>

            {/* Direct Surface Dropzone (PhaseThree.tsx: vault-dropzone-surface) */}
            <div
              className="stage-dropzone"
              data-hover={transferStage === "dropping" || transferStage === "active"}
            >
              <div className="stage-dropzone-head">
                <span className="stage-dropzone-icon" aria-hidden="true">
                  <Upload size={14} strokeWidth={1.75} />
                </span>
                <div>
                  <div className="stage-dropzone-title">{copy.dropZoneTitle}</div>
                  <div className="stage-dropzone-sub">{copy.dropZoneSub}</div>
                </div>
              </div>
            </div>

            {/* Clean TransferItemRow inside InsetGroup (PhaseThree.tsx) */}
            <div
              className="stage-transfer-card"
              data-visible={transferStage !== "idle"}
            >
              <div className="stage-transfer-row-top">
                <span
                  className={`stage-transfer-dir-icon ${transferDone ? "done" : ""}`}
                  aria-hidden="true"
                >
                  {transferDone ? (
                    <Check size={12} strokeWidth={2.2} />
                  ) : (
                    <ArrowUpFromLine size={12} strokeWidth={1.85} />
                  )}
                </span>
                <span className="stage-transfer-filename">{copy.act2.fileName}</span>
                <span className={`mono-data stage-transfer-pct ${transferDone ? "done" : ""}`}>
                  {`${transferPct}%`}
                </span>
              </div>

              <div className="stage-bar-track">
                <div
                  className={`stage-bar-fill ${transferDone ? "done" : ""}`}
                  style={{ transform: `scaleX(${transferPct / 100})` }}
                />
              </div>

              <div className="stage-transfer-meta">
                <span className="mono-data">{copy.act2.fileSize}</span>
                <span className="mono-data stage-transfer-speed">
                  {transferDone ? copy.act2.savedTo : copy.act2.fileSpeed}
                </span>
              </div>
            </div>
          </div>

          {/* ==========================================================
              VIEW 2 (ACT 3): Bidirectional Control (ShortcutsScreen.tsx)
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-active={activeAct === 2}
            aria-hidden={activeAct !== 2}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act3.desktopPanelTitle}</span>
              <span className="stage-connected-chip sm">
                <span className="status-led" aria-hidden="true" />
                {copy.phoneDevice}
              </span>
            </div>

            {/* Real InsetGroup: Sound Profile Segmented Bar + Flashlight Switch */}
            <div className="stage-bidir-panel">
              <div className="stage-ringer-bar" aria-hidden="true">
                <span className={ringerMode === "normal" ? "active" : ""}>
                  <Volume2 size={11} strokeWidth={1.75} />
                  <span>{copy.act3.ringerNormal}</span>
                </span>
                <span className={ringerMode === "vibrate" ? "active" : ""}>
                  <Vibrate size={11} strokeWidth={1.75} />
                  <span>{copy.act3.ringerVibrate}</span>
                </span>
                <span className={ringerMode === "silent" ? "active" : ""}>
                  <VolumeX size={11} strokeWidth={1.75} />
                  <span>{copy.act3.ringerSilent}</span>
                </span>
              </div>

              <div className="stage-bidir-row">
                <div className="stage-bidir-row-label">
                  <Flashlight
                    size={13}
                    strokeWidth={1.75}
                    className={isFlashlightOn ? "stage-icon-accent" : "stage-icon-muted"}
                    aria-hidden="true"
                  />
                  <span>{copy.act3.flashlightLabel}</span>
                </div>
                <div className="stage-bidir-row-right">
                  <span className="mono-data stage-bidir-state">
                    {isFlashlightOn ? copy.act3.flashlightOn : copy.act3.flashlightOff}
                  </span>
                  <span
                    className={isFlashlightOn ? "stage-mini-switch on" : "stage-mini-switch"}
                    aria-hidden="true"
                  >
                    <span className="stage-mini-switch-thumb" />
                  </span>
                </div>
              </div>
            </div>

            {/* Live PC Response Strip (Single InsetGroup with vertical hairline — zero card soup) */}
            <div className="stage-bidir-hud-strip">
              <div className="stage-bidir-hud-cell">
                <div className="stage-bidir-hud-head">
                  <Presentation size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                  <span>{copy.act3.contextApp}</span>
                </div>
                <div className="mono-data stage-bidir-slide-num">
                  {slideAdvanced ? copy.act3.slideCounterAfter : copy.act3.slideCounterBefore}
                </div>
              </div>

              <div className="stage-bidir-hud-cell">
                <div className="stage-bidir-hud-head">
                  <Volume2 size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                  <span>{copy.act3.winVolume}</span>
                  <span className="mono-data stage-bidir-vol-val">{`${volumePct}%`}</span>
                </div>
                <div className="stage-bar-track">
                  <div
                    className="stage-bar-fill"
                    style={{ transform: `scaleX(${volumePct / 100})` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ==========================================================
              VIEW 3 (ACT 4): Specialist Tools — Scanner -> Ctrl+V (ToolsScreen.tsx)
             ========================================================== */}
          <div
            className="stage-ws-view"
            data-active={activeAct === 3}
            aria-hidden={activeAct !== 3}
          >
            <div className="stage-ws-head">
              <span className="stage-ws-title">{copy.act4.scannerHeading}</span>
              <span className="stage-mode-pill">{copy.act4.modeDocument}</span>
            </div>

            <div className="stage-scan-stage" data-ready={scanReady}>
              <div className="stage-scan-preview-well">
                <div className="stage-scan-sheet">
                  <div className="stage-scan-sheet-head">
                    <ScanLine size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                    <span>{copy.act4.docTitle}</span>
                  </div>
                  <div className="stage-scan-lines" aria-hidden="true">
                    <span style={{ width: "86%" }} />
                    <span style={{ width: "70%" }} />
                    <span style={{ width: "92%" }} />
                    <span style={{ width: "56%" }} />
                  </div>
                </div>
              </div>

              <div className="stage-scan-ready">
                <span className="mono-data stage-scan-meta">{copy.act4.docMeta}</span>
                <div className="stage-scan-ready-pill" data-visible={scanReady}>
                  <ClipboardCheck size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{copy.act4.readyCtrlV}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
