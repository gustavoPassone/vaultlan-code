import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Newsletter } from "@/components/newsletter";
import { SiteShell } from "@/components/site-shell";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";

const path = "/newsletter";

export async function generateMetadata({ params }: PageProps<"/[locale]/newsletter">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Newsletter" });
  return { title: t("pageTitle"), description: t("description"), alternates: pageAlternates(locale, path) };
}

export default async function NewsletterPage({ params }: PageProps<"/[locale]/newsletter">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Newsletter" });
  return <SiteShell locale={locale} path={path}>
    <div className="site-frame page-stack newsletter-page">
      <header className="page-heading"><h1>{t("pageTitle")}</h1></header>
      <Newsletter locale={locale} />
    </div>
  </SiteShell>;
}
