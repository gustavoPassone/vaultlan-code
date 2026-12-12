import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Blog, type FeedLocale } from "./blog";
import { Card, Select, Switch, useToast } from "./components/ui";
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

  return [
    theme,
    async (value: Theme) => {
      await saveTheme(value);
      setTheme(value);
    },
  ] as const;
}

export function ProductSettings({
  locale,
  theme,
  onTheme,
  blog,
}: {
  locale: FeedLocale;
  theme: Theme;
  onTheme: (theme: Theme) => Promise<void>;
  blog: Blog;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [autostart, setAutostart] = useState<boolean>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    let current = true;
    let sequence = 0;
    const read = () => {
      const requested = ++sequence;
      void invoke<boolean>("autostart_status")
        .then((value) => {
          if (current && requested === sequence) setAutostart(value);
        })
        .catch(() => {});
    };
    read();
    window.addEventListener("focus", read);
    return () => {
      current = false;
      window.removeEventListener("focus", read);
    };
  }, []);

  async function changeAutostart(enabled: boolean) {
    setBusy(true);
    try {
      setAutostart(await invoke<boolean>("autostart_set", { enabled }));
      toast.success(t("ui.settingsSaved"));
    } catch {
      toast.error(t("phase4.settingError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={t("ui.settingsAppearanceTitle")}
      description={t("ui.settingsAppearanceSubtitle")}
      icon={<SlidersHorizontal size={17} strokeWidth={1.75} />}
    >
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={t("language")}
            value={locale}
            onChange={(event) => {
              void changeLanguage(event.currentTarget.value)
                .then(() => toast.success(t("ui.settingsSaved")))
                .catch(() => toast.error(t("phase4.settingError")));
            }}
          >
            {languages.map((code) => (
              <option key={code} value={code} lang={code}>
                {t(`languageNames.${code}`)}
              </option>
            ))}
          </Select>

          <Select
            label={t("phase4.theme")}
            value={theme}
            onChange={(event) => {
              const selected = themes.find((value) => value === event.currentTarget.value);
              if (selected) {
                void onTheme(selected)
                  .then(() => toast.success(t("ui.settingsSaved")))
                  .catch(() => toast.error(t("phase4.settingError")));
              }
            }}
          >
            {themes.map((value) => (
              <option key={value} value={value}>
                {t(`phase4.${value}`)}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
          <Switch
            checked={autostart ?? false}
            disabled={busy || autostart === undefined}
            label={t("phase4.autostart")}
            onChange={(enabled) => void changeAutostart(enabled)}
          />
          <Switch
            checked={blog.notify}
            disabled={blog.notifyBusy || !isTauri()}
            label={t("phase4.notify")}
            onChange={(enabled) => {
              void blog.setNotify(enabled).then(() => toast.success(t("ui.settingsSaved")));
            }}
          />
        </div>
      </div>
    </Card>
  );
}
