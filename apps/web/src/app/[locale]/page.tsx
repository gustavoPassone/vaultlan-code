import type { Metadata } from "next";
import Link from "next/link";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Globe2, Moon, Shield, Sun } from "lucide-react";
import { routing } from "@/i18n/routing";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "Home" });
  return {
    title: t("metaTitle"),
    description: t("description"),
    alternates: {
      canonical: `/${locale}`,
      languages: { en: "/en", pt: "/pt", es: "/es", "x-default": "/en" },
    },
  };
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const t = await getTranslations("Home");
  const blog = await getTranslations("Blog");

  return (
    <div className="site-frame mx-auto">
      <header className="site-header flex items-center justify-between gap-4">
        <div className="wordmark flex items-center gap-3">
          <Shield size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>{t("brand")}</span>
        </div>
        <div className="header-controls flex flex-wrap items-center justify-end gap-2">
          <nav className="language-nav flex items-center gap-1" aria-label={t("languages")}>
            <Globe2 size={16} strokeWidth={1.75} aria-hidden="true" />
            {routing.locales.map((language) => (
              <Link
                key={language}
                href={`/${language}`}
                hrefLang={language}
                lang={language}
                aria-label={t(`languageNames.${language}`)}
                aria-current={language === locale ? "page" : undefined}
              >
                {language.toUpperCase()}
              </Link>
            ))}
          </nav>
          <label className="theme-control">
            <input id="dark-mode" type="checkbox" className="sr-only" aria-label={t("darkMode")} />
            <Moon className="theme-moon" size={16} strokeWidth={1.75} aria-hidden="true" />
            <Sun className="theme-sun" size={16} strokeWidth={1.75} aria-hidden="true" />
          </label>
        </div>
      </header>
      <main className="hero">
        <h1>{t("heading")}</h1>
        <p>{t("description")}</p>
        <Link className="mt-6 inline-block underline underline-offset-4" href={`/${locale}/blog`}>
          {blog("title")}
        </Link>
      </main>
    </div>
  );
}
