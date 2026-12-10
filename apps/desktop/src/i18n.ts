import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { invoke, isTauri } from "@tauri-apps/api/core";

export const languages = ["en", "pt-BR", "es"] as const;
type Language = (typeof languages)[number];
export const themes = ["system", "dark", "light"] as const;
export type Theme = (typeof themes)[number];

const catalogs = {
  en: () => import("./locales/en.json"),
  "pt-BR": () => import("./locales/pt-BR.json"),
  es: () => import("./locales/es.json"),
};

function isLanguage(value: string | null | undefined): value is Language {
  return languages.some((language) => language === value);
}

const languageKey = "vaultlan.language";
const themeKey = "vaultlan.theme";
function localValue(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

let savedTheme: Theme = "dark";
export function themePreference() { return savedTheme; }

export async function initI18n() {
  const native = isTauri()
    ? await invoke<{ locale: Language | null; theme: Theme | null }>("product_preferences").catch(() => null)
    : null;
  const chosen = native?.locale ?? localValue(languageKey);
  const system = navigator.language.split("-")[0];
  const locale = isLanguage(chosen) ? chosen : system === "pt" ? "pt-BR" : system === "es" ? "es" : "en";
  const theme = native?.theme ?? localValue(themeKey);
  savedTheme = themes.find((option) => option === theme) ?? "dark";
  const { default: english } = await catalogs.en();
  const current = locale === "en" ? english : (await catalogs[locale]()).default;
  await i18n.use(initReactI18next).init({
    resources: { en: { translation: english }, [locale]: { translation: current } },
    lng: locale,
    fallbackLng: "en",
    supportedLngs: [...languages],
    interpolation: { escapeValue: false },
  });
}

export async function changeLanguage(value: string) {
  if (!isLanguage(value)) return;
  if (!i18n.hasResourceBundle(value, "translation")) {
    i18n.addResourceBundle(value, "translation", (await catalogs[value]()).default);
  }
  if (isTauri()) await invoke("product_preferences_set", { locale: value, theme: null });
  else localStorage.setItem(languageKey, value);
  await i18n.changeLanguage(value);
}

export async function saveTheme(theme: Theme) {
  if (isTauri()) await invoke("product_preferences_set", { locale: null, theme });
  else localStorage.setItem(themeKey, theme);
  savedTheme = theme;
}
