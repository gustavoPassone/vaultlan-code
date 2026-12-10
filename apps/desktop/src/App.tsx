import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  BellRing, BookOpen, ChevronDown, LayoutDashboard, Link2, Newspaper, Settings2, Shield,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { languageKey, languages } from "./i18n";
import { useLan, type Grant } from "./lan/api";
import { ConnectionIndicator, Dashboard, PairingPrompt, PairingScreen, SecuritySettings } from "./lan/Screens";
import { ExchangeDashboard, ExchangeSettings, NotificationHistory, useExchange } from "./lan/ExchangeScreens";
import { DesktopRemote, DesktopTransfers, DesktopTransferSettings } from "./lan/PhaseThree";

const sections = [
  { id: "pairing", Icon: Link2 },
  { id: "dashboard", Icon: LayoutDashboard },
  { id: "notifications", Icon: BellRing },
  { id: "docs", Icon: BookOpen },
  { id: "news", Icon: Newspaper },
  { id: "settings", Icon: Settings2 },
] as const;

type Section = (typeof sections)[number]["id"];

export function App() {
  const { i18n, t } = useTranslation();
  const [section, setSection] = useState<Section>("pairing");
  const [pointerNavigation, setPointerNavigation] = useState(false);
  const [trayError, setTrayError] = useState(false);
  const [grant, setGrant] = useState<Grant>();
  const snapshot = useLan();
  const exchange = useExchange();
  const sessionId = snapshot.pairing?.sessionId;
  const { hasLan, phase, pairingResult } = snapshot;
  useEffect(() => {
    if (sessionId || phase === "connected" || pairingResult || !hasLan) setGrant(undefined);
  }, [sessionId, phase, pairingResult, hasLan]);
  const reduceMotion = useReducedMotion();
  const locale = i18n.resolvedLanguage ?? "en";

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("brand");
    if (!isTauri()) return;

    let current = true;
    void invoke("set_tray_locale", { locale })
      .then(() => { if (current) setTrayError(false); })
      .catch(() => { if (current) setTrayError(true); });

    return () => { current = false; };
  }, [locale, t]);

  const title = t(`sections.${section}.title`);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="wordmark flex items-center gap-3">
          <Shield size={20} strokeWidth={1.75} aria-hidden="true" />
          {t("brand")}
        </div>
        <nav className="grid gap-1" aria-label={t("navigation")}>
          {sections.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={id === section ? "page" : undefined}
              className="nav-button flex items-center gap-3 text-left"
              onClick={(event) => {
                setPointerNavigation(event.detail > 0);
                setSection(id);
              }}
            >
              {id === section && (
                <motion.span
                  aria-hidden="true"
                  className="nav-selection"
                  layoutId="navigation-selection"
                  initial={false}
                  transition={pointerNavigation && !reduceMotion
                    ? { type: "spring", stiffness: 420, damping: 34 }
                    : { duration: 0 }}
                />
              )}
              <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
              <span>{t(`sections.${id}.title`)}</span>
            </button>
          ))}
        </nav>
        <ConnectionIndicator snapshot={snapshot} />
      </aside>
      <main className="workspace" aria-labelledby="section-heading">
        <h1 id="section-heading">{title}</h1>
        {section !== "dashboard" && section !== "pairing" && <p className="section-description">{t(`sections.${section}.description`)}</p>}
        {section === "pairing" && <PairingScreen snapshot={snapshot} grant={grant} onGrant={setGrant} />}
        {section === "dashboard" && <>
          <Dashboard snapshot={snapshot} />
          <ExchangeDashboard exchange={exchange} snapshot={snapshot} />
          <DesktopTransfers snapshot={snapshot} />
          <DesktopRemote snapshot={snapshot} />
        </>}
        {section === "notifications" && <NotificationHistory exchange={exchange} connected={phase === "connected"} />}
        {section === "settings" && (
          <div className="settings-field">
            <label htmlFor="language">{t("language")}</label>
            <div className="select-wrap">
              <select
                id="language"
                value={locale}
                onChange={(event) => {
                  const nextLocale = event.currentTarget.value;
                  localStorage.setItem(languageKey, nextLocale);
                  void i18n.changeLanguage(nextLocale);
                }}
              >
                {languages.map((code) => (
                  <option key={code} value={code} lang={code}>{t(`languageNames.${code}`)}</option>
                ))}
              </select>
              <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
            </div>
          </div>
        )}
        {section === "settings" && <>
          <ExchangeSettings exchange={exchange} />
          <SecuritySettings snapshot={snapshot} />
          <DesktopTransferSettings />
        </>}
        {trayError && <p className="tray-status" role="status">{t("tray.error")}</p>}
      </main>
      {snapshot.pairing && <PairingPrompt key={snapshot.pairing.sessionId} snapshot={snapshot} />}
    </div>
  );
}
