import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowRight, Fingerprint, ScanLine, Wifi } from "lucide-react";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { HeroDownload } from "@/components/hero-download";
import { JsonLd } from "@/components/json-ld";
import { BidirectionalControlSection } from "@/components/landing/BidirectionalControlSection";
import { DailyFeatures } from "@/components/landing/DailyFeatures";
import { FaqAccordion, type FaqItem } from "@/components/landing/FaqAccordion";
import { HowItWorksTimeline, type TimelineStep } from "@/components/landing/HowItWorksTimeline";
import { SpecialistToolsExplorer } from "@/components/landing/SpecialistToolsExplorer";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { Newsletter } from "@/components/newsletter";
import { PostList } from "@/components/post-list";
import { HeroProductStage } from "@/components/showcase/HeroProductStage";
import { SiteShell } from "@/components/site-shell";
import { VaultButton } from "@/components/ui/VaultButton";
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
  return {
    title: t("metaTitle"),
    description: t("description"),
    alternates: pageAlternates(locale),
    openGraph: {
      title: t("metaTitle"),
      description: t("description"),
      url: "/" + locale,
      siteName: site.name,
    },
  };
}

const comparisons = ["privacy", "direction", "account", "speed", "offline", "memory", "price"] as const;
const privacyPillars = [
  ["wifi", Wifi],
  ["pairing", ScanLine],
  ["networks", Fingerprint],
] as const;

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "Home" });
  const siteT = await getTranslations({ locale, namespace: "Site" });
  const userAgent = (await headers()).get("user-agent") ?? "";
  const { DB } = await getCloudflareEnv();
  const posts = DB
    ? (await listPublishedPosts(DB, { locale, limit: 4, offset: 0 }).catch(() => null))?.results ?? []
    : [];

  const steps: TimelineStep[] = [
    { number: "01", title: t("steps.1.title"), description: t("steps.1.description") },
    { number: "02", title: t("steps.2.title"), description: t("steps.2.description") },
    { number: "03", title: t("steps.3.title"), description: t("steps.3.description") },
  ];

  const faqItems: FaqItem[] = [1, 2, 3, 4, 5, 6, 7, 8].map((idx) => ({
    question: t(`faq.items.${idx}.q`),
    answer: t(`faq.items.${idx}.a`),
  }));

  const featureList = [1, 2, 3, 4, 5, 6, 7, 8].map((idx) => t(`seoFeatures.${idx}`));

  return (
    <SiteShell locale={locale}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: site.name,
          description: t("description"),
          url: site.origin + "/" + locale,
          operatingSystem: "Windows 10, Windows 11, Android",
          applicationCategory: "UtilitiesApplication",
          featureList,
          offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqItems.map(({ question, answer }) => ({
            "@type": "Question",
            name: question,
            acceptedAnswer: { "@type": "Answer", text: answer },
          })),
        }}
      />

      {/* Section 1: Centered Hero + Full-Width Updated Product Stage */}
      <section className="site-frame hero-centered">
        <div className="hero-header">
          <div className="hero-pill">
            <span className="status-led" aria-hidden />
            <span>{t("heroBadge")}</span>
          </div>
          <h1>
            {t("heading")} <span className="hero-accent">{t("headingEnd")}</span>
          </h1>
          <p className="hero-subtitle">{t("description")}</p>
          <HeroDownload
            locale={locale}
            initialPlatform={/android/i.test(userAgent) ? "android" : "windows"}
          />
        </div>
        <HeroProductStage />
      </section>

      {/* Section 2: How It Works in 3 Steps (Animated GSAP SVG Timeline) */}
      <section id="how-it-works" className="section-surface-band">
        <div className="site-frame section-block">
          <ScrollReveal className="section-heading">
            <span className="section-eyebrow" data-reveal-item>{t("stepsEyebrow")}</span>
            <h2 data-reveal-item>{t("stepsTitle")}</h2>
            <p data-reveal-item>{t("stepsDescription")}</p>
          </ScrollReveal>
          <HowItWorksTimeline steps={steps} />
        </div>
      </section>

      {/* Section 3: Bidirectional Control (2-Tab Interactive Switcher: Phone -> PC | PC -> Phone) */}
      <section id="bidirectional" className="site-frame section-block">
        <ScrollReveal className="section-heading">
          <span className="section-eyebrow" data-reveal-item>{t("bidirectional.eyebrow")}</span>
          <h2 data-reveal-item>{t("bidirectional.title")}</h2>
          <p data-reveal-item>{t("bidirectional.description")}</p>
        </ScrollReveal>
        <BidirectionalControlSection />
      </section>

      {/* Section 4: Everyday Features (Alternating Editorial Bands) */}
      <section id="features" className="section-surface-band">
        <div className="site-frame section-block">
          <ScrollReveal className="section-heading">
            <span className="section-eyebrow" data-reveal-item>{t("dailyEyebrow")}</span>
            <h2 data-reveal-item>{t("dailyTitle")}</h2>
            <p data-reveal-item>{t("dailyDescription")}</p>
          </ScrollReveal>
          <DailyFeatures />
        </div>
      </section>

      {/* Section 5: Specialist Tools for Real Pain Points (Interactive Master-Detail Explorer) */}
      <section id="tools" className="site-frame section-block">
        <ScrollReveal className="section-heading">
          <span className="section-eyebrow" data-reveal-item>{t("tools.eyebrow")}</span>
          <h2 data-reveal-item>{t("tools.title")}</h2>
          <p data-reveal-item>{t("tools.description")}</p>
        </ScrollReveal>
        <SpecialistToolsExplorer />
      </section>

      {/* Section 6: Why Zero-Cloud Matters (Clean Hairline Comparison Table) */}
      <section className="section-surface-band">
        <div className="site-frame section-block">
          <ScrollReveal className="section-heading">
            <span className="section-eyebrow" data-reveal-item>{t("comparisonEyebrow")}</span>
            <h2 data-reveal-item>{t("comparison")}</h2>
            <p data-reveal-item>{t("comparisonDescription")}</p>
          </ScrollReveal>
          <ScrollReveal>
            <div className="comparison-wrap" tabIndex={0} role="region" aria-label={t("comparison")}>
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th scope="col">{t("comparisonAspect")}</th>
                    <th scope="col">{t("comparisonLocalCol")}</th>
                    <th scope="col">{t("other")}</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map((aspect) => (
                    <tr key={aspect}>
                      <th scope="row">{t(aspect + ".label")}</th>
                      <td>{t(aspect + ".local")}</td>
                      <td>{t(aspect + ".cloud")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* Section 7: Privacy & Security Explained Without Jargon */}
      <section className="site-frame section-block">
        <ScrollReveal className="section-heading">
          <span className="section-eyebrow" data-reveal-item>{t("securityEyebrow")}</span>
          <h2 data-reveal-item>{t("securityTitle")}</h2>
          <p data-reveal-item>{t("securityDescription")}</p>
        </ScrollReveal>
        <ScrollReveal className="privacy-columns">
          {privacyPillars.map(([key, Icon]) => (
            <article key={key} className="privacy-col" data-reveal-item>
              <div className="privacy-col-head">
                <span className="privacy-icon-badge" aria-hidden>
                  <Icon size={18} strokeWidth={1.75} />
                </span>
                <h3>{t(key + ".title")}</h3>
              </div>
              <p>{t(key + ".description")}</p>
            </article>
          ))}
        </ScrollReveal>
      </section>

      {/* Section 8: Frequently Asked Questions (+ JSON-LD FAQPage) */}
      <section id="faq" className="section-surface-band">
        <div className="site-frame section-block">
          <ScrollReveal className="section-heading">
            <span className="section-eyebrow" data-reveal-item>{t("faq.eyebrow")}</span>
            <h2 data-reveal-item>{t("faq.title")}</h2>
            <p data-reveal-item>{t("faq.description")}</p>
          </ScrollReveal>
          <FaqAccordion items={faqItems} />
        </div>
      </section>

      {/* Section 9: Latest from VaultLAN Blog + Final CTA & Newsletter */}
      <section className="site-frame section-block">
        <div className="section-heading spread">
          <div>
            <span className="section-eyebrow">{t("blogEyebrow")}</span>
            <h2>{t("latest")}</h2>
          </div>
          <Link className="text-link" href={"/" + locale + "/blog"}>
            {t("allPosts")}
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
        <PostList locale={locale} posts={posts} />
      </section>

      <section className="section-surface-band">
        <div className="site-frame section-block">
          <div className="final-cta-grid">
            <ScrollReveal>
              <span className="section-eyebrow" data-reveal-item>{t("finalCta.eyebrow")}</span>
              <h2 data-reveal-item>{t("finalCta.title")}</h2>
              <p style={{ marginTop: "0.9rem", color: "var(--text-secondary)", fontSize: "1.02rem", lineHeight: 1.68, maxWidth: "46ch" }} data-reveal-item>
                {t("finalCta.description")}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "1.5rem" }} data-reveal-item>
                <VaultButton variant="primary" size="lg" href={"/" + locale + "/download"}>
                  <ArrowDownToLine size={18} strokeWidth={1.75} aria-hidden />
                  {siteT("downloadFree")}
                </VaultButton>
                <VaultButton variant="secondary" size="lg" href={"/" + locale + "/docs"}>
                  {t("finalCta.docsButton")}
                  <ArrowRight size={16} strokeWidth={1.75} className="vault-btn-icon vault-btn-icon-shift" aria-hidden />
                </VaultButton>
              </div>
            </ScrollReveal>
            <Newsletter locale={locale} />
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
