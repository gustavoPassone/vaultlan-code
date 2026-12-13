"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, Clipboard, FileUp, LifeBuoy, Link2, Radio, Search, ShieldCheck, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { guideCategories, type GuideSlug } from "@/config/guides";
import type { Locale } from "@/lib/seo";

const icons = {
  "getting-started": Link2,
  notifications: Bell,
  "clipboard-and-links": Clipboard,
  "file-transfer": FileUp,
  "media-and-remote": Radio,
  "specialist-tools": Sparkles,
  "privacy-and-security": ShieldCheck,
  troubleshooting: LifeBuoy,
};

const normalize = (value: string) =>
  value.normalize("NFD").replace(/[\p{M}\p{Pd}]/gu, "").toLocaleLowerCase();

export type SearchGuide = {
  slug: GuideSlug;
  title: string;
  description: string;
  text: string;
  category: (typeof guideCategories)[number];
};

export function DocsSearch({ locale, guides }: { locale: Locale; guides: SearchGuide[] }) {
  const t = useTranslations("Docs");
  const [query, setQuery] = useState("");
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
  const results = guides.filter((guide) => {
    const haystack = normalize(guide.title + " " + guide.text + " " + guide.description);
    return terms.every((term) => haystack.includes(term));
  });

  return (
    <>
      <label className="search-field">
        <Search size={19} strokeWidth={1.75} aria-hidden />
        <span className="sr-only">{t("search")}</span>
        <input
          type="search"
          placeholder={t("search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <p className="sr-only" aria-live="polite">
        {t("matches", { count: results.length })}
      </p>
      {results.length === 0 && <p className="empty-state">{t("noMatches")}</p>}
      {guideCategories.map((category) => {
        const group = results.filter((guide) => guide.category === category);
        if (!group.length) return null;
        return (
          <section className="docs-group" key={category}>
            <h2>{t("categories." + category)}</h2>
            <div className="docs-grouped-list">
              {group.map((guide) => {
                const Icon = icons[guide.slug];
                return (
                  <Link className="guide-row" href={"/" + locale + "/docs/" + guide.slug} key={guide.slug}>
                    <Icon size={20} strokeWidth={1.75} aria-hidden />
                    <span>
                      <strong>{guide.title}</strong>
                      <small>{guide.description}</small>
                    </span>
                    <ArrowUpRight size={17} strokeWidth={1.75} aria-hidden />
                  </Link>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}
