import serialize from "dom-serializer";
import { DomUtils, ElementType, parseDocument } from "htmlparser2";
import { sanitizedContent } from "./posts-repo";
import { safeEmbedUrl } from "./video";

type Section = { id: string; text: string; level: number };
type ArticleBlock =
  | { kind: "html"; html: string }
  | { kind: "code"; text: string; language?: string }
  | { kind: "video"; url: string; title: string }
  | { kind: "cta"; platform: "all" | "windows" | "android"; title: string; subtitle: string };

export function articleContent(html: string) {
  const root = parseDocument(sanitizedContent(html));
  const sections: Section[] = [];
  const used = new Set<string>();
  const blocks: ArticleBlock[] = [];
  const nodes = root.children;
  for (const node of DomUtils.findAll((element) => ["h2", "h3"].includes(element.name), nodes)) {
    const text = DomUtils.textContent(node).trim();
    if (!text) continue;
    const base = text.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
      .replace(/[^\p{Letter}\p{Number}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "section";
    let id = "section-" + base;
    for (let i = 2; used.has(id); i++) id = "section-" + base + "-" + i;
    used.add(id);
    node.attribs.id = id;
    sections.push({ id, text, level: node.name === "h2" ? 2 : 3 });
  }

  for (const node of nodes) {
    const element = node.type === ElementType.Tag ? node : undefined;
    const onlyChild = element?.children.length === 1 ? element.children[0] : undefined;
    const link = element?.name === "p" && onlyChild?.type === ElementType.Tag ? onlyChild : element;
    const video = link?.name === "a" && link.attribs["data-embed"] === "video" ? safeEmbedUrl(link.attribs.href) : null;
    const platform = element?.name === "aside" ? element.attribs["data-vaultlan-cta"] : null;
    if (video && link) {
      blocks.push({ kind: "video", url: video, title: DomUtils.textContent(link) });
    } else if (element && (platform === "all" || platform === "windows" || platform === "android")) {
      const title = DomUtils.findOne((child) => child.name === "strong", element.children);
      const subtitle = DomUtils.findOne((child) => child.name === "p", element.children);
      blocks.push({ kind: "cta", platform, title: title ? DomUtils.textContent(title) : "",
        subtitle: subtitle ? DomUtils.textContent(subtitle) : "" });
    } else if (element?.name === "pre") {
      const code = DomUtils.findOne((child) => child.name === "code", element.children);
      const language = code?.attribs.class?.split(/\s+/).find((item) => item.startsWith("language-"))?.slice(9);
      blocks.push({ kind: "code", text: DomUtils.textContent(element), language });
    } else if (element || DomUtils.textContent(node).trim()) {
      blocks.push({ kind: "html", html: serialize(node, { encodeEntities: "utf8" }) });
    }
  }
  return { sections, blocks };
}
