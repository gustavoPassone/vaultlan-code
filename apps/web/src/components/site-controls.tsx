"use client";

import { useRef, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { Menu, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Locale } from "@/lib/seo";
import { routing } from "@/i18n/routing";

const themeEvent = "vaultlan:theme";
const themeKey = "vaultlan-theme";

function subscribe(callback: () => void) {
  window.addEventListener(themeEvent, callback);
  return () => window.removeEventListener(themeEvent, callback);
}

function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

export function ThemeToggle() {
  const t = useTranslations("Site");
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return <button className="button icon-button" aria-label={t("darkMode")} aria-pressed={dark} onClick={() => {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(themeKey, theme); } catch {}
    window.dispatchEvent(new Event(themeEvent));
  }}>
    {dark ? <Sun size={18} strokeWidth={1.75} aria-hidden /> : <Moon size={18} strokeWidth={1.75} aria-hidden />}
  </button>;
}

export function LanguageLinks({ locale, paths }: { locale: Locale; paths: Record<string, string> }) {
  const t = useTranslations("Site");
  return <nav className="language-nav" aria-label={t("languages")}>
    {routing.locales.map((language) => <Link key={language} href={paths[language] ?? "/" + language + "/blog"}
      hrefLang={language} lang={language} aria-label={t("languageNames." + language)}
      aria-current={language === locale ? "page" : undefined}
      onNavigate={(event) => {
        const href = paths[language];
        if (!href || !(window.location.search || window.location.hash)) return;
        event.preventDefault();
        window.location.assign(href + window.location.search + window.location.hash);
      }}>{language.toUpperCase()}</Link>)}
  </nav>;
}

export function MobileMenu({ children }: { children: ReactNode }) {
  const t = useTranslations("Site");
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  return <details ref={details} className="mobile-menu" onKeyDown={(event) => {
    if (event.key !== "Escape" || !details.current?.open) return;
    details.current.open = false;
    trigger.current?.focus();
  }} onClick={(event) => {
    if (details.current && event.target instanceof Element && event.target.closest("a")) details.current.open = false;
  }}>
    <summary ref={trigger} className="button icon-button" aria-label={t("menu")}>
      <Menu size={20} strokeWidth={1.75} aria-hidden />
    </summary>
    <div className="mobile-panel">{children}</div>
  </details>;
}
