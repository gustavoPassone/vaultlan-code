import userDocsRaw from "@docs/USER_DOCS.json";
import { siteLanguage, type FeedLocale } from "./blog";

export type DocIconName = "link" | "bell" | "clipboard" | "file-up" | "radio" | "shield" | "wrench" | "sparkles";

export interface DocSection {
  id: string;
  heading: string;
  body: string;
}

export interface LocalizedDoc {
  slug: string;
  category: string;
  icon: DocIconName;
  caution: boolean;
  title: string;
  description: string;
  sections: DocSection[];
  tip: string;
}

interface RawDocGuide {
  slug: string;
  category: string;
  icon: DocIconName;
  caution: boolean;
  locales: Record<"en" | "pt" | "es", {
    title: string;
    description: string;
    sections: DocSection[];
    tip: string;
  }>;
}

interface RawDocsFile {
  version: number;
  guides: RawDocGuide[];
}

const docsFile = userDocsRaw as RawDocsFile;

export function getUserDocs(locale: FeedLocale): LocalizedDoc[] {
  const lang = siteLanguage(locale) as "en" | "pt" | "es";
  return docsFile.guides.map((guide) => {
    const content = guide.locales[lang] ?? guide.locales.en;
    return {
      slug: guide.slug,
      category: guide.category,
      icon: guide.icon,
      caution: guide.caution,
      title: content.title,
      description: content.description,
      sections: content.sections,
      tip: content.tip,
    };
  });
}
