import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowRight, Check, Monitor, Smartphone } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { SiteShell } from "@/components/site-shell";
import { CopyButton } from "@/components/copy-button";
import { VaultButton } from "@/components/ui/VaultButton";
import { downloadPlatform, downloadSources, downloadUrl, platforms, releaseHashes, thanksPath } from "@/config/downloads";
import { routing } from "@/i18n/routing";
import { pageAlternates } from "@/lib/seo";

const path = "/download";

export async function generateMetadata({ params }: PageProps<"/[locale]/download">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Download" });
  return { title: t("title"), description: t("description"), alternates: pageAlternates(locale, path) };
}

export default async function Downloads({ params, searchParams }: PageProps<"/[locale]/download">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const query = await searchParams;
  const onAndroid = /android/i.test((await headers()).get("user-agent") ?? "");
  const selected = downloadPlatform(query.platform ?? (onAndroid ? "android" : "windows"));
  const t = await getTranslations({ locale, namespace: "Download" });

  return <SiteShell locale={locale} path={path}>
    <div className="site-frame page-stack">
      <header className="page-heading"><h1>{t("title")}</h1><p>{t("description")}</p></header>
      <div className="download-grid">
        {[selected, ...platforms.filter((platform) => platform !== selected)].map((platform) => {
          const Icon = platform === "windows" ? Monitor : Smartphone;
          const checksum = releaseHashes[platform];
          const highlights = [1, 2, 3].map((idx) => t(`${platform}Highlights.${idx}`));
          return <section key={platform} className="panel download-card">
            <Icon size={30} strokeWidth={1.75} aria-hidden /><h2>{t(platform + "Version")}</h2>
            <p>{t(platform + "Requirements")}</p>
            <ul className="download-highlights">
              {highlights.map((item) => (
                <li key={item}>
                  <Check size={14} strokeWidth={2.2} aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <ul className="download-options">
              {downloadSources[platform].map((source, index) => {
                const available = !!downloadUrl(platform, source);
                return <li key={source}>
                  {available ? (
                    <VaultButton
                      variant={index === 0 ? "primary" : "secondary"}
                      href={thanksPath(locale, platform, source)}
                      className="w-full"
                    >
                      <span><strong>{t("sources." + source)}</strong></span>
                      <ArrowRight size={17} strokeWidth={1.75} className="vault-btn-icon vault-btn-icon-shift" aria-hidden />
                    </VaultButton>
                  ) : (
                    <Link className="pending-source" href={thanksPath(locale, platform, source)}>
                      <span><strong>{t("sources." + source)}</strong><small>{t("pending")}</small></span>
                      <ArrowRight size={17} strokeWidth={1.75} aria-hidden />
                    </Link>
                  )}
                </li>;
              })}
            </ul>
            <div className="hash-block">
              <h3>{t("integrity")}</h3>
              {checksum && /^[0-9a-f]{64}$/i.test(checksum) ? <><code>{checksum}</code><CopyButton text={checksum} /></>
                : <p>{t("hashPending")}</p>}
            </div>
          </section>;
        })}
      </div>
      <Link className="text-link" href={"/" + locale + "/docs"}>{t("docs")}<ArrowRight size={17} strokeWidth={1.75} aria-hidden /></Link>
    </div>
  </SiteShell>;
}
