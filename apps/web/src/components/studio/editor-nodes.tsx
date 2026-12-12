"use client";

import { Node, type NodeViewProps } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { Image as ImageIcon, Info, Lightbulb, Link2, ShieldAlert, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { safeEmbedUrl } from "@/lib/video";

export const tones = ["tip", "warning", "danger", "note"] as const;
export const platforms = ["all", "windows", "android"] as const;
const toneIcons = { tip: Lightbulb, warning: TriangleAlert, danger: ShieldAlert, note: Info };

function attr(value: unknown) { return typeof value === "string" ? value : ""; }

export function youtubeEmbed(value: string) {
  const url = URL.parse(value.trim());
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
  let id: string | null = null;
  if (url.hostname === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else if (/^\/(?:shorts|embed)\//.test(url.pathname)) id = url.pathname.split("/")[2] ?? null;
  }
  if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) return "https://www.youtube-nocookie.com/embed/" + id;
  return safeEmbedUrl(value)?.startsWith("https://www.youtube-nocookie.com/") ? safeEmbedUrl(value) : null;
}

function CalloutView({ node, updateAttributes }: NodeViewProps) {
  const t = useTranslations("Studio");
  const tone = tones.find((item) => item === node.attrs.tone) ?? "tip";
  const Icon = toneIcons[tone];
  return <NodeViewWrapper className="studio-node" data-callout={tone} contentEditable={false}>
    <div className="studio-node-header"><Icon size={18} strokeWidth={1.75} aria-hidden />
      <label><span className="sr-only">{t("calloutType")}</span>
        <select value={tone} onChange={(event) => updateAttributes({ tone: event.target.value })}>
          {tones.map((item) => <option key={item} value={item}>{t("tones." + item)}</option>)}
        </select>
      </label>
    </div>
    <label className="studio-field"><span>{t("blockTitle")}</span>
      <input maxLength={160} value={attr(node.attrs.title)} onChange={(event) => updateAttributes({ title: event.target.value })} />
    </label>
    <label className="studio-field"><span>{t("blockText")}</span>
      <textarea rows={2} maxLength={1500} value={attr(node.attrs.text)} onChange={(event) => updateAttributes({ text: event.target.value })} />
    </label>
  </NodeViewWrapper>;
}

function CtaView({ node, updateAttributes }: NodeViewProps) {
  const t = useTranslations("Studio");
  return <NodeViewWrapper className="studio-node studio-node-cta" contentEditable={false}>
    <div className="studio-node-header"><Link2 size={18} strokeWidth={1.75} aria-hidden /><strong>{t("blocks.cta")}</strong></div>
    <label className="studio-field"><span>{t("platform")}</span>
      <select value={attr(node.attrs.platform)} onChange={(event) => updateAttributes({ platform: event.target.value })}>
        {platforms.map((item) => <option key={item} value={item}>{t("platforms." + item)}</option>)}
      </select>
    </label>
    <label className="studio-field"><span>{t("blockTitle")}</span>
      <input maxLength={160} value={attr(node.attrs.title)} onChange={(event) => updateAttributes({ title: event.target.value })} />
    </label>
    <label className="studio-field"><span>{t("subtitle")}</span>
      <textarea rows={2} maxLength={600} value={attr(node.attrs.subtitle)} onChange={(event) => updateAttributes({ subtitle: event.target.value })} />
    </label>
  </NodeViewWrapper>;
}

function FigureView({ node, updateAttributes }: NodeViewProps) {
  const t = useTranslations("Studio");
  return <NodeViewWrapper className="studio-node studio-node-image" contentEditable={false}>
    <div className="studio-node-header"><ImageIcon size={18} strokeWidth={1.75} aria-hidden />{t("blocks.image")}</div>
    {/* eslint-disable-next-line @next/next/no-img-element -- Selected media already has its display size. */}
    <img src={attr(node.attrs.src)} alt={attr(node.attrs.alt)} />
    <label className="studio-field"><span>{t("altText")}</span>
      <input value={attr(node.attrs.alt)} maxLength={250} onChange={(event) => updateAttributes({ alt: event.target.value })} />
    </label>
    <label className="studio-field"><span>{t("caption")}</span>
      <input value={attr(node.attrs.caption)} maxLength={250} onChange={(event) => updateAttributes({ caption: event.target.value })} />
    </label>
  </NodeViewWrapper>;
}

export const Callout = Node.create({
  name: "studioCallout", group: "block", atom: true, draggable: true,
  addAttributes() { return { tone: { default: "tip" }, title: { default: "" }, text: { default: "" } }; },
  parseHTML() {
    return [{ tag: "aside[data-callout]", getAttrs: (node) => ({
      tone: node.getAttribute("data-callout"), title: node.querySelector("strong")?.textContent ?? "",
      text: node.querySelector("p")?.textContent ?? "",
    }) }];
  },
  renderHTML({ node }) {
    return ["aside", { "data-callout": node.attrs.tone }, ["strong", attr(node.attrs.title)], ["p", attr(node.attrs.text)]];
  },
  addNodeView() { return ReactNodeViewRenderer(CalloutView); },
});

export const CardCta = Node.create({
  name: "studioCta", group: "block", atom: true, draggable: true,
  addAttributes() { return { platform: { default: "all" }, title: { default: "" }, subtitle: { default: "" } }; },
  parseHTML() {
    return [{ tag: "aside[data-vaultlan-cta]", getAttrs: (node) => ({
      platform: node.getAttribute("data-vaultlan-cta"), title: node.querySelector("strong")?.textContent ?? "",
      subtitle: node.querySelector("p")?.textContent ?? "",
    }) }];
  },
  renderHTML({ node }) {
    return ["aside", { "data-vaultlan-cta": node.attrs.platform }, ["strong", attr(node.attrs.title)], ["p", attr(node.attrs.subtitle)]];
  },
  addNodeView() { return ReactNodeViewRenderer(CtaView); },
});

export const Figure = Node.create({
  name: "studioFigure", group: "block", atom: true, draggable: true,
  addAttributes() { return { src: { default: "" }, alt: { default: "" }, caption: { default: "" } }; },
  parseHTML() {
    return [{ tag: "figure", getAttrs(node) {
      const img = node.querySelector("img");
      return !img ? false : { src: img.getAttribute("src"), alt: img.getAttribute("alt"),
        caption: node.querySelector("figcaption")?.textContent ?? "" };
    } }];
  },
  renderHTML({ node }) {
    const img = ["img", { src: node.attrs.src, alt: node.attrs.alt }] as const;
    return node.attrs.caption ? ["figure", img, ["figcaption", attr(node.attrs.caption)]] : ["figure", img];
  },
  addNodeView() { return ReactNodeViewRenderer(FigureView); },
});

function VideoView({ node, updateAttributes }: NodeViewProps) {
  const t = useTranslations("Studio");
  const value = attr(node.attrs.url);
  return <NodeViewWrapper className="studio-node" contentEditable={false}>
    <div className="studio-node-header"><Link2 size={18} strokeWidth={1.75} aria-hidden />{t("blocks.video")}</div>
    <label className="studio-field"><span>{t("videoUrl")}</span>
      <input value={value} onChange={(event) => updateAttributes({ url: event.target.value })} maxLength={2048} />
    </label>
    {value && !youtubeEmbed(value) && <small className="studio-error" role="status">{t("invalidVideo")}</small>}
    <label className="studio-field"><span>{t("blockTitle")}</span>
      <input value={attr(node.attrs.title)} onChange={(event) => updateAttributes({ title: event.target.value })} maxLength={160} />
    </label>
  </NodeViewWrapper>;
}

export const Video = Node.create({
  name: "studioVideo", group: "block", atom: true, draggable: true,
  addAttributes() { return { url: { default: "" }, title: { default: "" } }; },
  parseHTML() {
    return [{ tag: "a[data-embed='video']", priority: 1000, getAttrs(node) {
      const url = youtubeEmbed(node.getAttribute("href") ?? "");
      return url ? { url, title: node.textContent ?? "" } : false;
    } }];
  },
  renderHTML({ node }) {
    const url = youtubeEmbed(attr(node.attrs.url));
    return url ? ["a", { href: url, "data-embed": "video" }, attr(node.attrs.title)]
      : ["p", attr(node.attrs.title)];
  },
  addNodeView() { return ReactNodeViewRenderer(VideoView); },
});
