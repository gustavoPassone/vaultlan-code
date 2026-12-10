import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Blog, type FeedLocale } from "./blog";
import { changeLanguage, languages, saveTheme, themePreference, themes, type Theme } from "./i18n";

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(themePreference);

  useLayoutEffect(() => {
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme = theme === "system" ? (scheme.matches ? "dark" : "light") : theme;
    };
    apply();
    if (isTauri()) void getCurrentWindow().setTheme(theme === "system" ? null : theme).catch(() => {});
    scheme.addEventListener("change", apply);
    return () => scheme.removeEventListener("change", apply);
  }, [theme]);

  return [theme, async (value: Theme) => { await saveTheme(value); setTheme(value); }] as const;
}

export function ProductSettings({ locale, theme, onTheme, blog }: {
  locale: FeedLocale; theme: Theme; onTheme: (theme: Theme) => Promise<void>; blog: Blog;
}) {
  const { t } = useTranslation();
  const [autostart, setAutostart] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let current = true;
    let sequence = 0;
    const read = () => {
      const requested = ++sequence;
      void invoke<boolean>("autostart_status")
        .then((value) => { if (current && requested === sequence) { setAutostart(value); setError(false); } })
        .catch(() => { if (current && requested === sequence) setError(true); });
    };
    read();
    window.addEventListener("focus", read);
    return () => { current = false; window.removeEventListener("focus", read); };
  }, []);

  async function changeAutostart(enabled: boolean) {
    setBusy(true);
    setError(false);
    try {
      setAutostart(await invoke<boolean>("autostart_set", { enabled }));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <section className="lan-area lan-security phase3-panel product-settings">
    <h2>{t("phase4.general")}</h2>
    <div className="product-selects">
      <label className="settings-field">
        {t("language")}
        <span className="select-wrap">
          <select value={locale} onChange={(event) => {
            setError(false);
            void changeLanguage(event.currentTarget.value).catch(() => setError(true));
          }}>
            {languages.map((code) => <option key={code} value={code} lang={code}>{t(`languageNames.${code}`)}</option>)}
          </select>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </label>
      <label className="settings-field">
        {t("phase4.theme")}
        <span className="select-wrap">
          <select value={theme} onChange={(event) => {
            const selected = themes.find((value) => value === event.currentTarget.value);
            if (selected) {
              setError(false);
              void onTheme(selected).catch(() => setError(true));
            }
          }}>
            {themes.map((value) => <option key={value} value={value}>{t(`phase4.${value}`)}</option>)}
          </select>
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
        </span>
      </label>
    </div>
    <label className="exchange-toggle">
      <input type="checkbox" role="switch" checked={autostart ?? false} disabled={busy || autostart === undefined}
        onChange={(event) => void changeAutostart(event.currentTarget.checked)} />
      {t("phase4.autostart")}
    </label>
    <label className="exchange-toggle">
      <input type="checkbox" role="switch" checked={blog.notify} disabled={blog.notifyBusy || !isTauri()}
        onChange={(event) => void blog.setNotify(event.currentTarget.checked)} />
      {t("phase4.notify")}
    </label>
    {(error || blog.failed) && <p role="alert" className="editorial-error">{t("phase4.settingError")}</p>}
  </section>;
}
