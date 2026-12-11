import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Mail } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { SiteShell } from "@/components/site-shell";
import { site } from "@/config/site";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";

const pages = ["privacy", "terms", "about", "contact"] as const;

export function generateStaticParams() {
  return pages.map((institutional) => ({ institutional }));
}

async function getPage({ params }: PageProps<"/[locale]/[institutional]">) {
  const { locale, institutional } = await params;
  const page = pages.find((value) => value === institutional);
  if (!page || !hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Institutional" });
  return { page, locale, t, path: "/" + page };
}

export async function generateMetadata(props: PageProps<"/[locale]/[institutional]">): Promise<Metadata> {
  const { page, locale, path, t } = await getPage(props);
  return { title: t(page + ".title"), description: t(page + ".description"), alternates: pageAlternates(locale, path) };
}

export default async function Institutional(props: PageProps<"/[locale]/[institutional]">) {
  const { page, locale, path, t } = await getPage(props);
  const sections = t.raw(page + ".sections") as { id: string; title: string; body: string }[];
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.contactEmail) ? site.contactEmail : null;
  return <SiteShell locale={locale} path={path}>
    <article className="site-frame page-stack institutional">
      <header className="page-heading"><h1>{t(page + ".title")}</h1><p>{t(page + ".description")}</p></header>
      <div className="reader-body">
        {sections.map((section) => <section key={section.id}>
          <h2 id={section.id}>{section.title}</h2>
          <p>{section.body}</p>
          {page === "contact" && section.id === "support" && <div className="alternative-links">
            <a className="text-link" href={site.github + "/issues"}>{t("contact.issues")}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></a>
            <Link className="text-link" href={"/" + locale + "/docs"}>{t("contact.guides")}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></Link>
          </div>}
          {page === "contact" && section.id === "security" && <div className="alternative-links">
            <a className="text-link" href={site.github + "/security"}>{t("contact.security")}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></a>
            {email && <a className="text-link" href={"mailto:" + email}><Mail size={16} strokeWidth={1.75} aria-hidden />{email}</a>}
          </div>}
        </section>)}
        {page === "about" && <a className="text-link" href={site.github}>{t("about.github")}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></a>}
        {page === "privacy" && <Link className="text-link" href={"/" + locale + "/contact"}>{t("privacy.contact")}<ArrowUpRight size={16} strokeWidth={1.75} aria-hidden /></Link>}
      </div>
    </article>
  </SiteShell>;
}
