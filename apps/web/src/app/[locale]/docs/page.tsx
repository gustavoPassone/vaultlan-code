import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { DocsSearch } from "@/components/docs-search";
import { SiteShell } from "@/components/site-shell";
import { guides } from "@/config/guides";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";

const path = "/docs";

export async function generateMetadata({ params }: PageProps<"/[locale]/docs">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Docs" });
  return { title: t("title"), description: t("description"), alternates: pageAlternates(locale, path) };
}

export default async function Docs({ params }: PageProps<"/[locale]/docs">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Docs" });
  return <SiteShell locale={locale} path={path}>
    <div className="site-frame page-stack">
      <header className="page-heading"><h1>{t("title")}</h1><p>{t("description")}</p></header>
      <DocsSearch locale={locale} guides={guides.map((guide) => {
        const content = guide.locales[locale] ?? guide.locales.en;
        return {
          slug: guide.slug,
          category: guide.category,
          title: content.title,
          description: content.description,
          text:
            content.sections.map((section) => `${section.heading} ${section.body}`).join(" ") +
            " " +
            content.tip,
        };
      })} />
    </div>
  </SiteShell>;
}
