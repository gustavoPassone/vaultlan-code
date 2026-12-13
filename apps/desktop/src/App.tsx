import { useGSAP } from "@gsap/react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import gsap from "gsap";
import { BellRing, BookOpen, LayoutDashboard, Link2, Newspaper, Settings2, SlidersHorizontal, Wrench } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBlog, type FeedLocale } from "./blog";
import { TitleBar, ToastProvider, useToast } from "./components/ui";
import { AndroidMediaCard } from "./lan/AndroidMediaCard";
import { useLan, type Grant } from "./lan/api";
import { DeviceControlsList, ExchangeSettings, NotificationHistory, useExchange } from "./lan/ExchangeScreens";
import { DesktopTransfers, DesktopTransferSettings, useControls, useTransfers } from "./lan/PhaseThree";
import { ShortcutsScreen } from "./lan/ShortcutsScreen";
import { ToolsScreen } from "./lan/ToolsScreen";
import {
  ConnectedDeviceHero,
  ConnectionIndicator,
  DashboardEmptyState,
  PairingPrompt,
  PairingScreen,
  SecuritySettings,
} from "./lan/Screens";
import { ProductSettings, useTheme } from "./ProductSettings";

gsap.registerPlugin(useGSAP);

const Documentation = lazy(() => import("./editorial").then(({ Documentation }) => ({ default: Documentation })));
const BlogPage = lazy(() => import("./editorial").then(({ BlogPage }) => ({ default: BlogPage })));
const BlogDashboard = lazy(() => import("./editorial").then(({ BlogDashboard }) => ({ default: BlogDashboard })));

type Section = "dashboard" | "pairing" | "notifications" | "shortcuts" | "tools" | "docs" | "news" | "settings";

const navGroups = [
  {
    labelKey: "sidebar.groupConnection",
    items: [
      { id: "dashboard", Icon: LayoutDashboard },
      { id: "pairing", Icon: Link2 },
    ],
  },
  {
    labelKey: "sidebar.groupActivity",
    items: [
      { id: "notifications", Icon: BellRing },
      { id: "shortcuts", Icon: SlidersHorizontal },
      { id: "tools", Icon: Wrench },
    ],
  },
  {
    labelKey: "sidebar.groupSystem",
    items: [
      { id: "docs", Icon: BookOpen },
      { id: "news", Icon: Newspaper },
      { id: "settings", Icon: Settings2 },
    ],
  },
] as const;

function AppShell() {
  const { i18n, t } = useTranslation();
  const toast = useToast();
  const [section, setSection] = useState<Section>("dashboard");
  const [animateNext, setAnimateNext] = useState(false);
  const [grant, setGrant] = useState<Grant>();
  const workspaceRef = useRef<HTMLDivElement>(null);

  const snapshot = useLan();
  const exchange = useExchange();
  const controls = useControls();
  const transfers = useTransfers();

  const sessionId = snapshot.pairing?.sessionId;
  const { hasLan, phase, pairingResult } = snapshot;

  useEffect(() => {
    if (sessionId || phase === "connected" || pairingResult || !hasLan) setGrant(undefined);
  }, [sessionId, phase, pairingResult, hasLan]);

  const activeLocale = i18n.resolvedLanguage;
  const locale: FeedLocale = activeLocale === "pt-BR" || activeLocale === "es" ? activeLocale : "en";
  const blog = useBlog(locale, section === "news");
  const [theme, changeTheme] = useTheme();

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("brand");
    if (!isTauri()) return;

    let current = true;
    void invoke("set_tray_locale", { locale }).catch(() => {
      if (current) toast.warning(t("tray.error"));
    });

    return () => {
      current = false;
    };
  }, [locale, t, toast]);

  useGSAP(
    () => {
      if (!animateNext || !workspaceRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          workspaceRef.current,
          { opacity: 0, y: 6 },
          { opacity: 1, y: 0, duration: 0.18, ease: "power3.out", clearProps: "transform,opacity" },
        );
        const groups = workspaceRef.current?.querySelectorAll("[data-bento-card]");
        if (groups && groups.length > 1) {
          gsap.fromTo(
            groups,
            { opacity: 0, y: 8 },
            {
              opacity: 1,
              y: 0,
              duration: 0.2,
              stagger: 0.04,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
          );
        }
      });
      return () => mm.revert();
    },
    { scope: workspaceRef, dependencies: [section] },
  );

  const navigate = (next: Section, pointer: boolean) => {
    setAnimateNext(pointer);
    setSection(next);
  };

  const title = t(`sections.${section}.title`);
  const description = section === "docs" ? t("sections.docs.description") : null;
  const isConnected = phase === "connected" && !!snapshot.peer;

  return (
    <div className="vault-window">
      <TitleBar transfers={transfers} />

      <div className="vault-body">
        <aside className="vault-sidebar">
          <nav aria-label={t("navigation")} className="flex flex-1 flex-col">
            {navGroups.map((group) => (
              <div key={group.labelKey} className="vault-nav-group">
                <div className="vault-nav-group-label">{t(group.labelKey)}</div>
                <div className="grid gap-1">
                  {group.items.map(({ id, Icon }) => {
                    const active = id === section;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        className="vault-nav-item"
                        onClick={(event) => navigate(id, event.detail > 0)}
                      >
                        <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{t(`sections.${id}.title`)}</span>
                        {id === "news" && blog.unread && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]"
                            title={t("phase4.unread")}
                          >
                            <span className="sr-only">{t("phase4.unread")}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <ConnectionIndicator snapshot={snapshot} />
        </aside>

        <main className="vault-workspace" aria-labelledby="section-heading">
          <div ref={workspaceRef} className="vault-workspace-inner">
            <header className="vault-page-header">
              <div>
                <h1 id="section-heading" className="vault-page-title">
                  {title}
                </h1>
                {description && <p className="vault-page-subtitle">{description}</p>}
              </div>
            </header>

            {section === "dashboard" && (
              <div className="grid gap-6">
                {isConnected ? (
                  <>
                    <ConnectedDeviceHero snapshot={snapshot} controls={controls} />
                    <div className="grid items-start gap-6 lg:grid-cols-12">
                      <div className="grid gap-6 lg:col-span-6">
                        <DeviceControlsList exchange={exchange} snapshot={snapshot} controls={controls} />
                        <AndroidMediaCard snapshot={snapshot} />
                      </div>
                      <div className="grid gap-6 lg:col-span-6">
                        <DesktopTransfers snapshot={snapshot} rows={transfers} />
                        <Suspense fallback={null}>
                          <BlogDashboard blog={blog} open={() => navigate("news", true)} />
                        </Suspense>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="grid gap-6">
                    <DashboardEmptyState snapshot={snapshot} onOpenPairing={() => navigate("pairing", true)} />
                    <Suspense fallback={null}>
                      <BlogDashboard blog={blog} open={() => navigate("news", true)} />
                    </Suspense>
                  </div>
                )}
              </div>
            )}

            {section === "pairing" && <PairingScreen snapshot={snapshot} grant={grant} onGrant={setGrant} />}

            {section === "notifications" && <NotificationHistory exchange={exchange} connected={isConnected} />}

            {section === "shortcuts" && (
              <ShortcutsScreen
                snapshot={snapshot}
                controls={controls}
                onOpenPairing={() => navigate("pairing", true)}
              />
            )}

            {section === "tools" && (
              <ToolsScreen
                snapshot={snapshot}
                controls={controls}
                onOpenPairing={() => navigate("pairing", true)}
              />
            )}

            <Suspense fallback={null}>
              {section === "docs" && <Documentation locale={locale} />}
              {section === "news" && <BlogPage locale={locale} blog={blog} />}
            </Suspense>

            {section === "settings" && (
              <div className="grid gap-6">
                <div className="grid items-start gap-6 lg:grid-cols-2">
                  <ProductSettings locale={locale} theme={theme} onTheme={changeTheme} blog={blog} />
                  <ExchangeSettings exchange={exchange} />
                </div>
                <div className="grid items-start gap-6 lg:grid-cols-2">
                  <DesktopTransferSettings controls={controls} />
                </div>
                <SecuritySettings snapshot={snapshot} />
              </div>
            )}
          </div>
        </main>
      </div>

      {snapshot.pairing && <PairingPrompt key={snapshot.pairing.sessionId} snapshot={snapshot} />}
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
