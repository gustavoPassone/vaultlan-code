import { Fragment } from "react";
import { getTranslations } from "next-intl/server";
import { articleContent } from "@/lib/article-content";
import type { Locale } from "@/lib/seo";
import { AdSlot } from "./ads";
import { CopyButton } from "./copy-button";
import { VideoEmbed } from "./video-embed";

export async function ArticleBody({ content, locale }: { content: ReturnType<typeof articleContent>; locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "Blog" });
  const midpoint = Math.floor(content.blocks.length / 2);
  return <div className="reader-body article-content">
    {content.blocks.map((block, index) => <Fragment key={index}>
      {block.kind === "html" && <div className="article-html" dangerouslySetInnerHTML={{ __html: block.html }} />}
      {block.kind === "video" && <VideoEmbed url={block.url} title={block.title} />}
      {block.kind === "code" && <div className="code-block">
        <div className="code-heading"><span>{t("code")}</span><CopyButton text={block.text} /></div>
        <pre tabIndex={0}><code>{block.text}</code></pre>
      </div>}
      {midpoint > 0 && index === midpoint - 1 && <AdSlot slot="blog_article_middle" />}
    </Fragment>)}
    {midpoint === 0 && <AdSlot slot="blog_article_middle" />}
  </div>;
}
