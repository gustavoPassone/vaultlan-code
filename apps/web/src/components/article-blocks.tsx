import { Fragment } from "react";
import { ArrowDownToLine } from "lucide-react";
import type { articleContent } from "@/lib/article-content";
import type { Locale } from "@/lib/seo";
import { AdSlot } from "./ads";
import { CopyButton } from "./copy-button";
import { VaultButton } from "./ui/VaultButton";
import { VideoEmbed } from "./video-embed";

export function ArticleBlocks({ content, locale, codeLabel, downloadLabel, ads = false }: {
  content: ReturnType<typeof articleContent>; locale: Locale; codeLabel: string; downloadLabel: string; ads?: boolean;
}) {
  const midpoint = Math.max(0, Math.floor(content.blocks.length / 2) - 1);
  return <div className="reader-body article-content">
    {content.blocks.map((block, index) => <Fragment key={index}>
      {block.kind === "html" && <div className="article-html" dangerouslySetInnerHTML={{ __html: block.html }} />}
      {block.kind === "video" && <VideoEmbed url={block.url} title={block.title} />}
      {block.kind === "code" && <div className="code-block">
        <div className="code-heading">
          <span>{codeLabel}{block.language && block.language !== "text" && " · " + block.language}</span>
          <CopyButton text={block.text} />
        </div>
        <pre tabIndex={0}><code>{block.text}</code></pre>
      </div>}
      {block.kind === "cta" && <aside className="panel reader-cta editorial-download">
        {block.title && <h3>{block.title}</h3>}{block.subtitle && <p>{block.subtitle}</p>}
        <VaultButton variant="primary" href={"/" + locale + "/download" + (block.platform === "all" ? "" : "?platform=" + block.platform)}>
          <ArrowDownToLine size={17} strokeWidth={1.75} aria-hidden />{downloadLabel}
        </VaultButton>
      </aside>}
      {ads && index === midpoint && <AdSlot slot="blog_article_middle" />}
    </Fragment>)}
  </div>;
}
