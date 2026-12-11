import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronDown, CircleAlert, Lightbulb } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { SiteShell } from "@/components/site-shell";
import { site } from "@/config/site";
import { guides, type GuideSlug } from "@/config/guides";
import { routing } from "@/i18n/routing";
import { breadcrumb, pageAlternates } from "@/lib/seo";

const sectionIds = ["first", "second", "third"] as const;
const caution = new Set<GuideSlug>(["getting-started", "privacy-and-security", "troubleshooting"]);

export function generateStaticParams() {
  return guides.map(({ slug }) => ({ slug }));
}

async function guideContent({ params }: PageProps<"/[locale]/docs/[slug]">) {
  const { locale, slug } = await params;
  const guide = guides.find((entry) => entry.slug === slug);
  if (!hasLocale(routing.locales, locale) || !guide) notFound();
  const t = await getTranslations({ locale, namespace: "Docs" });
  return { locale, guide, t, path: "/docs/" + guide.slug };
}

export async function generateMetadata(props: PageProps<"/[locale]/docs/[slug]">): Promise<Metadata> {
  const { locale, guide, t, path } = await guideContent(props);
  return { title: t("guides." + guide.slug + ".title"), description: t("guides." + guide.slug + ".description"),
    alternates: pageAlternates(locale, path) };
}

export default async function GuidePage(props: PageProps<"/[locale]/docs/[slug]">) {
  const { locale, guide, t, path } = await guideContent(props);
  const key = "guides." + guide.slug;
  const headings = t.raw(key + ".headings") as string[];
  const steps = t.raw(key + ".steps") as string[];
  const base = "/" + locale;
  const Icon = caution.has(guide.slug) ? CircleAlert : Lightbulb;
  const title = t(key + ".title");
  const index = sectionIds.map((id, position) => <a href={"#" + id} key={id}>{headings[position]}</a>);

  return <SiteShell locale={locale} path={path}>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "TechArticle",
      headline: title, description: t(key + ".description"), inLanguage: locale,
      url: site.origin + base + path, publisher: { "@type": "Organization", name: site.name } }} />
    <JsonLd data={breadcrumb([{ label: site.name, path: base }, { label: t("title"), path: base + "/docs" },
      { label: title, path: base + path }])} />
    <div className="site-frame reader-grid docs-reader">
      <nav className="reader-nav guide-nav" aria-label={t("navigation")}>
        <Link className="reader-nav-title" href={base + "/docs"}>{t("title")}</Link>
        {guides.map(({ slug }) => <Link key={slug} href={base + "/docs/" + slug} aria-current={slug === guide.slug ? "page" : undefined}>
          {t("guides." + slug + ".title")}
        </Link>)}
      </nav>
      <article>
        <header className="page-heading"><h1>{title}</h1><p>{t(key + ".description")}</p></header>
        <details className="mobile-index">
          <summary>{t("onPage")}<ChevronDown size={17} strokeWidth={1.75} aria-hidden /></summary>
          <nav className="reader-nav" aria-label={t("onPage")}>{index}</nav>
        </details>
        <div className="reader-body">
          {sectionIds.map((id, index) => <section key={id}>
            <h2 id={id}>{headings[index]}</h2><p>{steps[index]}</p>
          </section>)}
          <aside className="callout">
            <Icon size={21} strokeWidth={1.75} aria-hidden />
            <div><h3>{t(caution.has(guide.slug) ? "attention" : "tip")}</h3><p>{t(key + ".tip")}</p></div>
          </aside>
          <aside className="panel reader-cta">
            <h2>{t("nextTitle")}</h2><p>{t("nextBody")}</p>
            <Link className="text-link" href={base + "/newsletter"}>{t("newsletter")}<ArrowRight size={16} strokeWidth={1.75} aria-hidden /></Link>
            <Link className="text-link" href={base + "/blog"}>{t("blog")}<ArrowRight size={16} strokeWidth={1.75} aria-hidden /></Link>
          </aside>
        </div>
      </article>
      <nav className="reader-nav page-index" aria-label={t("onPage")}>
        <p className="reader-nav-title">{t("onPage")}</p>
        {index}
      </nav>
    </div>
  </SiteShell>;
}
