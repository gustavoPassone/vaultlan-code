import { getTranslations } from "next-intl/server";
import type { articleContent } from "@/lib/article-content";
import type { Locale } from "@/lib/seo";
import { ArticleBlocks } from "./article-blocks";

export async function ArticleBody({ content, locale }: { content: ReturnType<typeof articleContent>; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "Blog" });
  return <ArticleBlocks content={content} locale={locale} codeLabel={t("code")} downloadLabel={t("download")} ads />;
}
