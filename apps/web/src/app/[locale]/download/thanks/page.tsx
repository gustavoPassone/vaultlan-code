import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowRight, ShieldCheck } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdSlot } from "@/components/ads";
import { Newsletter } from "@/components/newsletter";
import { PostList } from "@/components/post-list";
import { SiteShell } from "@/components/site-shell";
import { VaultButton } from "@/components/ui/VaultButton";
import { downloadPlatform, downloadSource, downloadSources, downloadUrl, thanksPath } from "@/config/downloads";
import { routing } from "@/i18n/routing";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { listPublishedPosts } from "@/lib/posts-repo";
import { pageAlternates } from "@/lib/seo";

const path = "/download/thanks";

export async function generateMetadata({ params }: PageProps<"/[locale]/download/thanks">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Download" });
  return { title: t("thanksTitle"), alternates: pageAlternates(locale, path), robots: { index: false, follow: true } };
}

export default async function Thanks({ params, searchParams }: PageProps<"/[locale]/download/thanks">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const query = await searchParams;
  const platform = downloadPlatform(query.platform);
  const source = downloadSource(platform, query.source);
  const href = downloadUrl(platform, source);
  const t = await getTranslations({ locale, namespace: "Download" });
  const { DB } = await getCloudflareEnv();
  const posts = DB ? (await listPublishedPosts(DB, { locale, limit: 3, offset: 0 }).catch(() => null))?.results ?? [] : [];

  return <SiteShell locale={locale} path={path}>
    <div className="site-frame page-stack">
      <header className="page-heading">
        <Link href={"/" + locale + "/download?platform=" + platform} className="text-link">{t("allDownloads")}</Link>
        <h1>{t(platform + "InstallTitle")}</h1>
        <p>{t(href ? "installDescription" : "releasePending")}</p>
        {href && <VaultButton variant="primary" size="lg" href={href} external>
          <ArrowDownToLine size={18} strokeWidth={1.75} aria-hidden />{t("sources." + source)}
        </VaultButton>}
        <div className="alternative-links download-alternatives">
          {downloadSources[platform].filter((item) => item !== source).map((item) =>
            <Link className="text-link" href={thanksPath(locale, platform, item)} key={item}>
              {t("sources." + item)}{!downloadUrl(platform, item) && <small>{t("pending")}</small>}
            </Link>)}
        </div>
      </header>
      <ol className="install-steps">
        {[1, 2, 3].map((index) => <li key={index}>
          <span className="step-number" aria-hidden>{index}</span>
          <div><h2>{t(platform + "Steps." + index + ".title")}</h2><p>{t(platform + "Steps." + index + ".body")}</p></div>
        </li>)}
      </ol>
      <aside className="callout">
        <ShieldCheck size={22} strokeWidth={1.75} aria-hidden />
        <div><h2>{t(platform + "WarningTitle")}</h2><p>{t(platform + "Warning")}</p>
          <Link className="text-link" href={"/" + locale + "/contact#security"}>{t("report")}<ArrowRight size={16} strokeWidth={1.75} aria-hidden /></Link>
        </div>
      </aside>
      <AdSlot slot="download_thanks_banner" />
      <Newsletter locale={locale} />
      <section><h2>{t("firstReads")}</h2><PostList locale={locale} posts={posts} /></section>
    </div>
  </SiteShell>;
}
