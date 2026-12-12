import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { VaultShield } from "./VaultShield";

export function TitleBar() {
  const { t } = useTranslation();
  const [maximized, setMaximized] = useState(false);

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
    </header>
  );
}
