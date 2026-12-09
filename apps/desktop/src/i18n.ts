import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import ptBR from "./locales/pt-BR.json";
import es from "./locales/es.json";

export const languages = ["en", "pt-BR", "es"] as const;
type Language = (typeof languages)[number];

function isLanguage(value: string | null): value is Language {
  return languages.some((language) => language === value);
}

export const languageKey = "vaultlan.language";
const savedLanguage = localStorage.getItem(languageKey);
const systemLanguage = navigator.language.split("-")[0];
const initialLanguage = isLanguage(savedLanguage)
  ? savedLanguage
  : systemLanguage === "pt" ? "pt-BR" : systemLanguage === "es" ? "es" : "en";

export async function initI18n() {
  await i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      "pt-BR": { translation: ptBR },
      es: { translation: es },
    },
    lng: initialLanguage,
    fallbackLng: "en",
    supportedLngs: [...languages],
    interpolation: { escapeValue: false },
  });
}
