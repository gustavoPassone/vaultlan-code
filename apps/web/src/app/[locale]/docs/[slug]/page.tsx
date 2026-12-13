import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronDown, CircleAlert, Lightbulb } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/json-ld";
import { SiteShell } from "@/components/site-shell";
import { site } from "@/config/site";
import { getGuide, guides } from "@/config/guides";
import { routing } from "@/i18n/routing";
import { breadcrumb, pageAlternates } from "@/lib/seo";

export function generateStaticParams() {
  return guides.map(({ slug }) => ({ slug }));
}

async function guideContent({ params }: PageProps<"/[locale]/docs/[slug]">) {
  const { locale, slug } = await params;
  const guide = getGuide(slug);
  if (!hasLocale(routing.locales, locale) || !guide) notFound();
  const t = await getTranslations({ locale, namespace: "Docs" });
  const content = guide.locales[locale] ?? guide.locales.en;
  return { locale, guide, content, t, path: "/docs/" + guide.slug };
}

export async function generateMetadata(props: PageProps<"/[locale]/docs/[slug]">): Promise<Metadata> {
  const { locale, content, path } = await guideContent(props);
  return {
    title: content.title,
    description: content.description,
    alternates: pageAlternates(locale, path),
  };
}

export default async function GuidePage(props: PageProps<"/[locale]/docs/[slug]">) {
  const { locale, guide, content, t, path } = await guideContent(props);
  const base = "/" + locale;
  const Icon = guide.caution ? CircleAlert : Lightbulb;
  const title = content.title;
  const index = content.sections.map((section) => (
    <a href={"#" + section.id} key={section.id}>
      {section.heading}
    </a>
  ));

  return (
    <SiteShell locale={locale} path={path}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "TechArticle",
          headline: title,
          description: content.description,
          inLanguage: locale,
          url: site.origin + base + path,
          publisher: { "@type": "Organization", name: site.name },
        }}
      />
      <JsonLd
        data={breadcrumb([
          { label: site.name, path: base },
          { label: t("title"), path: base + "/docs" },
          { label: title, path: base + path },
        ])}
      />
      <div className="site-frame reader-grid docs-reader">
        <nav className="reader-nav guide-nav" aria-label={t("navigation")}>
          <Link className="reader-nav-title" href={base + "/docs"}>
            {t("title")}
          </Link>
          {guides.map((entry) => {
            const entryContent = entry.locales[locale] ?? entry.locales.en;
            return (
              <Link
                key={entry.slug}
                href={base + "/docs/" + entry.slug}
                aria-current={entry.slug === guide.slug ? "page" : undefined}
              >
                {entryContent.title}
              </Link>
            );
          })}
        </nav>
        <article>
          <header className="page-heading">
            <h1>{title}</h1>
            <p>{content.description}</p>
          </header>
          <details className="mobile-index">
            <summary>
              {t("onPage")}
              <ChevronDown size={17} strokeWidth={1.75} aria-hidden />
            </summary>
            <nav className="reader-nav" aria-label={t("onPage")}>
              {index}
            </nav>
          </details>
          <div className="reader-body">
            {content.sections.map((section) => (
              <section key={section.id}>
                <h2 id={section.id}>{section.heading}</h2>
                <p>{section.body}</p>
              </section>
            ))}
            <aside className="callout">
              <Icon size={21} strokeWidth={1.75} aria-hidden />
              <div>
                <h3>{t(guide.caution ? "attention" : "tip")}</h3>
                <p>{content.tip}</p>
              </div>
            </aside>
            <aside className="panel reader-cta">
              <h2>{t("nextTitle")}</h2>
              <p>{t("nextBody")}</p>
              <Link className="text-link" href={base + "/newsletter"}>
                {t("newsletter")}
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
              </Link>
              <Link className="text-link" href={base + "/blog"}>
                {t("blog")}
                <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
              </Link>
            </aside>
          </div>
        </article>
        <nav className="reader-nav page-index" aria-label={t("onPage")}>
          <p className="reader-nav-title">{t("onPage")}</p>
          {index}
        </nav>
      </div>
    </SiteShell>
  );
}
