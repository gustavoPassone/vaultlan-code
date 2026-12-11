import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowRight, LockKeyhole, ScanLine, Wifi } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { HeroDownload } from "@/components/hero-download";
import { JsonLd } from "@/components/json-ld";
import { PostList } from "@/components/post-list";
import { Showcase } from "@/components/showcase";
import { SiteShell } from "@/components/site-shell";
import { site } from "@/config/site";
import { routing } from "@/i18n/routing";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { listPublishedPosts } from "@/lib/posts-repo";
import { pageAlternates } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Home" });
  return { title: t("metaTitle"), description: t("description"), alternates: pageAlternates(locale),
    openGraph: { title: t("metaTitle"), description: t("description"), url: "/" + locale, siteName: site.name } };
}

const security = [["pairing", ScanLine], ["encryption", LockKeyhole], ["networks", Wifi]] as const;
const comparisons = ["privacy", "latency", "account", "memory", "price"] as const;

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Home" });
  const userAgent = (await headers()).get("user-agent") ?? "";
  const { DB } = await getCloudflareEnv();
  const posts = DB ? (await listPublishedPosts(DB, { locale, limit: 4, offset: 0 }).catch(() => null))?.results ?? [] : [];

  return <SiteShell locale={locale}>
    <JsonLd data={{
      "@context": "https://schema.org", "@type": "SoftwareApplication", name: site.name,
      description: t("description"), url: site.origin + "/" + locale,
      operatingSystem: "Windows 10, Windows 11, Android", applicationCategory: "UtilitiesApplication",
      offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
    }} />
    <section className="site-frame hero">
      <div className="hero-copy">
        <h1>{t("heading")} <span>{t("headingEnd")}</span></h1>
        <p>{t("description")}</p>
        <HeroDownload locale={locale} initialPlatform={/android/i.test(userAgent) ? "android" : "windows"} />
      </div>
      <div className="hero-product" id="features"><Showcase /></div>
    </section>
    <section className="security-band"><div className="site-frame section-block">
      <div className="section-heading"><h2>{t("securityTitle")}</h2><p>{t("securityDescription")}</p></div>
      <div className="security-grid">{security.map(([key, Icon]) => <article key={key}>
        <Icon size={24} strokeWidth={1.75} aria-hidden /><h3>{t(key + ".title")}</h3><p>{t(key + ".description")}</p>
      </article>)}</div>
    </div></section>
    <section className="site-frame section-block comparison">
      <div className="section-heading"><h2>{t("comparison")}</h2><p>{t("comparisonDescription")}</p></div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label={t("comparison")}>
        <table className="comparison-table">
          <thead><tr><th scope="col">{t("comparisonAspect")}</th><th scope="col">{site.name}</th><th scope="col">{t("other")}</th></tr></thead>
          <tbody>{comparisons.map((aspect) => <tr key={aspect}><th scope="row">{t(aspect + ".label")}</th>
            <td>{t(aspect + ".local")}</td><td>{t(aspect + ".cloud")}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
    <section className="site-frame section-block landing-posts">
      <div className="section-heading spread"><h2>{t("latest")}</h2>
        <Link className="text-link" href={"/" + locale + "/blog"}>{t("allPosts")}<ArrowRight size={17} strokeWidth={1.75} aria-hidden /></Link>
      </div>
      <PostList locale={locale} posts={posts} />
    </section>
  </SiteShell>;
}
