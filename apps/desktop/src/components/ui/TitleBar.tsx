import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ArrowDownToLine, ArrowUpFromLine, Check, Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Transfer } from "../../lan/PhaseThree";
import { VaultShield } from "./VaultShield";

export function TitleBar({ transfers = [] }: { transfers?: Transfer[] }) {
  const { t } = useTranslation();
  const [maximized, setMaximized] = useState(false);
  const [doneBanner, setDoneBanner] = useState<string | null>(null);
  const previousActiveRef = useRef<Map<string, Transfer>>(new Map());
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    let active = true;
    let unlisten: (() => void) | undefined;

    const sync = () => {
      void win.isMaximized().then((value) => {
        if (active) setMaximized(value);
      }).catch(() => {});
    };

    sync();
    void win.onResized(sync).then((dispose) => {
      if (active) unlisten = dispose;
      else dispose();
    }).catch(() => {});

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const activeTransfers = useMemo(
    () => transfers.filter((row) => row.stage === "active" || row.stage === "waiting"),
    [transfers],
  );

  // Show a brief 3-second completion pill when an active transfer completes, then auto-clear
  useEffect(() => {
    const prevMap = previousActiveRef.current;
    let justCompleted: Transfer | undefined;
    for (const row of transfers) {
      if (row.stage === "complete" && prevMap.has(row.id)) {
        justCompleted = row;
      }
    }

    const nextActive = new Map<string, Transfer>();
    for (const row of activeTransfers) {
      nextActive.set(row.id, row);
    }
    previousActiveRef.current = nextActive;

    if (activeTransfers.length > 0) {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
      setDoneBanner(null);
      return;
    }

    if (justCompleted) {
      setDoneBanner(justCompleted.name);
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
      clearTimerRef.current = window.setTimeout(() => {
        setDoneBanner(null);
        clearTimerRef.current = null;
      }, 3000);
    }
  }, [transfers, activeTransfers]);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    };
  }, []);

  const primaryActive = activeTransfers[0];
  const progressFraction = useMemo(() => {
    if (activeTransfers.length === 0) return doneBanner ? 1 : 0;
    const totalSize = activeTransfers.reduce((sum, r) => sum + r.size, 0);
    const totalBytes = activeTransfers.reduce((sum, r) => sum + r.bytes, 0);
    if (totalSize <= 0) return 0.15;
    return Math.min(1, Math.max(0.02, totalBytes / totalSize));
  }, [activeTransfers, doneBanner]);

  const progressPercent = Math.floor(progressFraction * 100);
  const showIndicator = activeTransfers.length > 0 || doneBanner !== null;

  const handleMinimize = () => {
    if (!isTauri()) return;
    void getCurrentWindow().minimize().catch(() => {});
  };

  const handleToggleMaximize = () => {
    if (!isTauri()) return;
    const win = getCurrentWindow();
    void win.toggleMaximize()
      .then(() => win.isMaximized())
      .then(setMaximized)
      .catch(() => {});
  };

  const handleCloseToTray = () => {
    if (!isTauri()) return;
    void getCurrentWindow().close().catch(() => {
      void getCurrentWindow().hide().catch(() => {});
    });
  };

  return (
    <header className="vault-titlebar">
      <div
        className="flex h-full min-w-0 flex-1 items-center gap-3 pr-3"
        data-tauri-drag-region=""
        onDoubleClick={handleToggleMaximize}
      >
        <div className="vault-titlebar-brand" data-tauri-drag-region="">
          <span
            aria-hidden="true"
            data-tauri-drag-region=""
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
          >
            <VaultShield size={14} />
          </span>
          <span className="vault-titlebar-name" data-tauri-drag-region="">
            {t("brand")}
          </span>
        </div>

        <div className="flex-1" data-tauri-drag-region="" />

        {showIndicator && (
          <div
            role="status"
            aria-live="polite"
            className={`vault-titlebar-transfer ${
              doneBanner && !primaryActive ? "vault-titlebar-transfer-done" : ""
            }`}
          >
            {primaryActive ? (
              <>
                {primaryActive.sending ? (
                  <ArrowUpFromLine size={12} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ArrowDownToLine size={12} strokeWidth={2} aria-hidden="true" />
                )}
                <span className="max-w-[140px] truncate">{primaryActive.name}</span>
                <span className="font-tabular font-semibold">{progressPercent}%</span>
              </>
            ) : (
              <>
                <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>{t("phase3.complete")}</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="vault-win-controls" role="group" aria-label={t("titlebar.windowControls")}>
        <button
          type="button"
          className="vault-win-btn"
          title={t("titlebar.minimize")}
          aria-label={t("titlebar.minimize")}
          onClick={handleMinimize}
        >
          <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="vault-win-btn"
          title={t(maximized ? "titlebar.restore" : "titlebar.maximize")}
          aria-label={t(maximized ? "titlebar.restore" : "titlebar.maximize")}
          onClick={handleToggleMaximize}
        >
          {maximized
            ? <Copy size={12} strokeWidth={1.75} aria-hidden="true" className="-scale-x-100" />
            : <Square size={12} strokeWidth={1.75} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="vault-win-btn vault-win-btn-close"
          title={t("titlebar.closeToTray")}
          aria-label={t("titlebar.closeToTray")}
          onClick={handleCloseToTray}
        >
          <X size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div
        aria-hidden="true"
        className="vault-titlebar-progress"
        data-visible={showIndicator}
        data-done={Boolean(doneBanner && !primaryActive)}
        style={{ transform: `scaleX(${showIndicator ? progressFraction : 0})` }}
      />
    </header>
  );
}
