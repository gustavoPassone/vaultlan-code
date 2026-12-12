import Link from "next/link";
import { ArrowDownToLine, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { categories } from "@/lib/posts-repo";
import { localizedPaths, type Locale } from "@/lib/seo";
import { site } from "@/config/site";
import { VaultButton } from "./ui/VaultButton";
import { Newsletter } from "./newsletter";
import { LanguageLinks, MobileMenu, ThemeToggle } from "./site-controls";

export async function SiteShell({ locale, path = "", languages = localizedPaths(path), children }: {
  locale: Locale; path?: string; languages?: Record<string, string>; children: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "Site" });
  const blog = await getTranslations({ locale, namespace: "Blog" });
  const base = "/" + locale;
  const navigation = [
    ["features", base + "#features"],
    ["howItWorks", base + "#how-it-works"],
    ["docs", base + "/docs"],
    ["blog", base + "/blog"],
    ["download", base + "/download"],
  ] as const;

  const nav = (
    <nav aria-label={t("navigation")} className="main-nav">
      {navigation.map(([label, href]) => (
        <Link
          key={href}
          href={href}
          aria-current={path && href === base + path ? "page" : undefined}
        >
          {t(label)}
        </Link>
      ))}
    </nav>
  );

  return (
    <>
      <a className="skip-link" href="#main-content">
        {t("skip")}
      </a>
      <header className="site-header">
        <div className="site-frame header-inner">
          <Link className="wordmark" href={base}>
            <span className="brand-symbol">
              <ShieldCheck size={19} strokeWidth={1.75} aria-hidden />
            </span>
            {site.name}
          </Link>
          <div className="desktop-nav">{nav}</div>
          <div className="header-tools">
            <div className="desktop-languages">
              <LanguageLinks locale={locale} paths={languages} />
            </div>
            <ThemeToggle />
            <VaultButton
              variant="primary"
              size="sm"
              href={base + "/download"}
              className="header-download"
            >
              <ArrowDownToLine size={16} strokeWidth={1.75} aria-hidden />
              {t("downloadFree")}
            </VaultButton>
            <MobileMenu>
              {nav}
              <LanguageLinks locale={locale} paths={languages} />
              <VaultButton variant="primary" href={base + "/download"} className="w-full">
                <ArrowDownToLine size={16} strokeWidth={1.75} aria-hidden />
                {t("downloadFree")}
              </VaultButton>
            </MobileMenu>
          </div>
        </div>
      </header>
      <main id="main-content">{children}</main>
      <footer className="site-footer">
        <div className="site-frame footer-grid">
          <div>
            <Link className="wordmark footer-brand" href={base}>
              <ShieldCheck size={21} strokeWidth={1.75} aria-hidden />
              {site.name}
            </Link>
            <h2>{t("product")}</h2>
            <Link href={base + "/download?platform=windows"}>{t("windows")}</Link>
            <Link href={base + "/download?platform=android"}>{t("android")}</Link>
            <Link href={base + "/docs"}>{t("docs")}</Link>
          </div>
          <div>
            <h2>{t("blog")}</h2>
            {categories.map((category) => (
              <Link key={category} href={base + "/blog?category=" + category}>
                {blog("categories." + category)}
              </Link>
            ))}
          </div>
          <div>
            <h2>{t("transparency")}</h2>
            {(["privacy", "terms", "about", "contact"] as const).map((page) => (
              <Link key={page} href={base + "/" + page}>
                {t(page)}
              </Link>
            ))}
          </div>
          <Newsletter locale={locale} compact />
        </div>
      </footer>
    </>
  );
}
