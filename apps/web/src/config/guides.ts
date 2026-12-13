// Auto-synced from monorepo root docs/USER_DOCS.json (single source of truth).
import userDocsRaw from "./user-docs.generated.json";
import type { Locale } from "@/lib/seo";

export type GuideCategory = "start" | "daily" | "help";
export type GuideIcon = "link" | "bell" | "clipboard" | "file-up" | "radio" | "shield" | "wrench" | "sparkles";

export interface DocSection {
  id: string;
  heading: string;
  body: string;
}

export interface LocalizedDocContent {
  title: string;
  description: string;
  sections: DocSection[];
  tip: string;
}

export interface MasterDocGuide {
  slug: GuideSlug;
  category: GuideCategory;
  icon: GuideIcon;
  caution: boolean;
  locales: Record<Locale, LocalizedDocContent>;
}

interface MasterDocsFile {
  version: number;
  categories: GuideCategory[];
  guides: MasterDocGuide[];
}

export const guideCategories = ["start", "daily", "help"] as const;

export type GuideSlug =
  | "getting-started"
  | "notifications"
  | "clipboard-and-links"
  | "file-transfer"
  | "media-and-remote"
  | "specialist-tools"
  | "privacy-and-security"
  | "troubleshooting";

const masterDocs = userDocsRaw as MasterDocsFile;

export const guides: readonly MasterDocGuide[] = masterDocs.guides;

export function getGuide(slug: string): MasterDocGuide | undefined {
  return guides.find((entry) => entry.slug === slug);
}

export function getLocalizedGuide(slug: GuideSlug, locale: Locale): LocalizedDocContent {
  const entry = guides.find((item) => item.slug === slug);
  if (!entry) {
    throw new Error(`Unknown documentation guide slug: ${slug}`);
  }
  return entry.locales[locale] ?? entry.locales.en;
}
