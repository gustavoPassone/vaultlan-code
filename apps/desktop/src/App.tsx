import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  BellRing, BookOpen, LayoutDashboard, Link2, Newspaper, Settings2, Shield,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBlog, type FeedLocale } from "./blog";
import { ProductSettings, useTheme } from "./ProductSettings";
import { useLan, type Grant } from "./lan/api";
import { ConnectionIndicator, Dashboard, PairingPrompt, PairingScreen, SecuritySettings } from "./lan/Screens";
import { ExchangeDashboard, ExchangeSettings, NotificationHistory, useExchange } from "./lan/ExchangeScreens";
import { DesktopRemote, DesktopTransfers, DesktopTransferSettings } from "./lan/PhaseThree";

const Documentation = lazy(() => import("./editorial").then(({ Documentation }) => ({ default: Documentation })));
const BlogPage = lazy(() => import("./editorial").then(({ BlogPage }) => ({ default: BlogPage })));
const BlogDashboard = lazy(() => import("./editorial").then(({ BlogDashboard }) => ({ default: BlogDashboard })));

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
  const activeLocale = i18n.resolvedLanguage;
  const locale: FeedLocale = activeLocale === "pt-BR" || activeLocale === "es" ? activeLocale : "en";
  const blog = useBlog(locale, section === "news");
  const [theme, changeTheme] = useTheme();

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
              {id === "news" && <AnimatePresence initial={false}>
                {blog.unread && <motion.span className="nav-unread" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }} transition={{ duration: reduceMotion ? 0 : .15 }}>
                  <span className="sr-only">{t("phase4.unread")}</span>
                </motion.span>}
              </AnimatePresence>}
            </button>
          ))}
        </nav>
        <ConnectionIndicator snapshot={snapshot} />
      </aside>
      <main className="workspace" aria-labelledby="section-heading">
        <h1 id="section-heading">{title}</h1>
        {section === "notifications" && <p className="section-description">{t("sections.notifications.description")}</p>}
        {section === "pairing" && <PairingScreen snapshot={snapshot} grant={grant} onGrant={setGrant} />}
        {section === "dashboard" && <>
          <Dashboard snapshot={snapshot} />
          <ExchangeDashboard exchange={exchange} snapshot={snapshot} />
          <DesktopTransfers snapshot={snapshot} />
          <DesktopRemote snapshot={snapshot} />
          <Suspense fallback={null}><BlogDashboard blog={blog} open={() => { setPointerNavigation(false); setSection("news"); }} /></Suspense>
        </>}
        {section === "notifications" && <NotificationHistory exchange={exchange} connected={phase === "connected"} />}
        <Suspense fallback={null}>
          {section === "docs" && <Documentation locale={locale} />}
          {section === "news" && <BlogPage locale={locale} blog={blog} />}
        </Suspense>
        {section === "settings" && <>
          <ProductSettings locale={locale} theme={theme} onTheme={changeTheme} blog={blog} />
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
