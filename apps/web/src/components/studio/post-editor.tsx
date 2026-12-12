"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, ArrowDown, ArrowUp, Eye, ImagePlus, Plus, Save, X } from "lucide-react";
import type { Editor } from "@tiptap/react";
import type { articleContent } from "@/lib/article-content";
import type { Locale } from "@/lib/seo";
import type { Post, Translation } from "@/lib/posts-repo";
import { readingStats, slugFromTitle } from "@/lib/writing";
import { site } from "@/config/site";
import { ArticleBlocks } from "@/components/article-blocks";
import { jsonRequest, studioRequest, StudioRequestError, useStudioError } from "./client";
import { StudioDialog } from "./dialog";
import { MediaPicker, StudioThumbnail } from "./images";
import { WritingEditor } from "./writing-editor";
import { youtubeEmbed } from "./editor-nodes";

const locales = ["pt", "en", "es"] as const;
const categories = ["productivity", "security", "guides", "releases"] as const;
const statuses = ["draft", "published", "scheduled"] as const;
type Faq = { question: string; answer: string };
type Content = ReturnType<typeof articleContent>;

function array<T>(value?: string): T[] {
  try {
    const parsed = value && JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function StudioPostEditor({ locale, initial, initialGroup, translations }: {
  locale: Locale; initial?: Post; initialGroup?: string; translations: Translation[];
}) {
  const t = useTranslations("Studio");
  const blog = useTranslations("Blog");
  const describe = useStudioError();
  const router = useRouter();
  const editor = useRef<Editor | null>(null);
  const savedId = useRef(initial?.id);
  const saving = useRef(false);
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const action = useRef<() => void>(() => {});
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState("");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugManual, setSlugManual] = useState(!!initial);
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [language, setLanguage] = useState<Locale>(locale);
  const [category, setCategory] = useState<Post["category"]>(initial?.category ?? "guides");
  const [status, setStatus] = useState<Post["status"]>(initial?.status ?? "draft");
  const [published, setPublished] = useState((initial?.published_at ?? "").slice(0, 16));
  const [highlight, setHighlight] = useState(initial ? !!initial.highlight_in_apps : true);
  const [group, setGroup] = useState(initialGroup ?? "");
  const [tags, setTags] = useState<string[]>(array(initial?.tags_json));
  const [tag, setTag] = useState("");
  const [faq, setFaq] = useState<Faq[]>(array(initial?.faq_json));
  const [seoTitle, setSeoTitle] = useState(initial?.seo_title ?? "");
  const [seo, setSeo] = useState(initial?.seo_description ?? "");
  const [coverUrl, setCoverUrl] = useState(initial?.cover_url ?? "");
  const [coverAlt, setCoverAlt] = useState(initial?.cover_alt ?? "");
  const [selectCover, setSelectCover] = useState(false);
  const [words, setWords] = useState({ words: 0, minutes: initial?.reading_time_min ?? 1 });
  const [excerptFallback, setExcerptFallback] = useState("");
  const [preview, setPreview] = useState<Content>();

  const mark = useCallback(() => { revision.current++; setDirty(true); setSaved(false); }, []);
  const onEditor = useCallback((current: Editor) => {
    editor.current = current;
    const text = current.getText({ blockSeparator: " " });
    setWords(readingStats(text));
    setExcerptFallback(text.trim().slice(0, 280));
    setReady(true);
  }, []);
  const onChange = useCallback((current: Editor) => {
    const text = current.getText({ blockSeparator: " " });
    setWords(readingStats(text));
    setExcerptFallback(text.trim().slice(0, 280));
    mark();
  }, [mark]);
  const resolvedExcerpt = excerpt.trim() || excerptFallback || title.trim();
  const shareTitle = seoTitle.trim() || title.trim();

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        action.current();
      }
    }
    function exit(event: BeforeUnloadEvent) {
      if (revision.current !== savedRevision.current) { event.preventDefault(); event.returnValue = ""; }
    }
    function link(event: MouseEvent) {
      if (revision.current === savedRevision.current || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor || anchor.target === "_blank" || anchor.getAttribute("href")?.startsWith("#")) return;
      if (anchor.hostname === location.hostname && anchor.pathname === location.pathname && anchor.search === location.search) return;
      if (!window.confirm(t("unsavedWarning"))) { event.preventDefault(); event.stopPropagation(); }
    }
    window.addEventListener("keydown", keys);
    window.addEventListener("beforeunload", exit);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("beforeunload", exit);
      document.removeEventListener("click", link, true);
    };
  }, [t]);

  function payload(current: Editor) {
    if (!title.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new StudioRequestError("TITLE_OR_SLUG");
    if (status === "scheduled" && !published) throw new StudioRequestError("SCHEDULE_DATE");
    if (coverUrl && !coverAlt.trim()) throw new StudioRequestError("IMAGE_ALT_REQUIRED");
    if (faq.some(({ question, answer }) => !question.trim() || !answer.trim())) throw new StudioRequestError("FAQ_REQUIRED");
    let issue: string | undefined;
    current.state.doc.descendants((node) => {
      if (node.type.name === "studioFigure" && !node.attrs.alt?.trim()) issue = "IMAGE_ALT_REQUIRED";
      if (node.type.name === "studioVideo" && !youtubeEmbed(node.attrs.url)) issue = "INVALID_VIDEO";
    });
    if (issue) throw new StudioRequestError(issue);
    return {
      title: title.trim(), slug, excerpt: resolvedExcerpt, locale: language, category, status,
      content_json: current.getJSON(), content_html: current.getHTML(),
      ...(group.trim() && { translation_group_id: group.trim().toLowerCase() }),
      published_at: status === "scheduled" ? new Date(published + ":00Z").toISOString() : null,
      highlight_in_apps: highlight, tags_json: tags, faq_json: faq,
      seo_title: seoTitle.trim() || null, seo_description: seo.trim() || null,
      cover_url: coverUrl || null, cover_alt: coverAlt.trim() || null,
    };
  }
  async function save() {
    const current = editor.current;
    if (!current || saving.current || preview || selectCover) return;
    saving.current = true;
    const snapshot = revision.current;
    setBusy(true);
    setFailure("");
    try {
      const input = payload(current);
      const id = savedId.current;
      const { post } = await studioRequest<{ post: Post }>(id ? "/posts/" + id : "/posts", jsonRequest(id ? "PUT" : "POST", input));
      savedId.current = post.id;
      if (!input.translation_group_id && group === "") setGroup(post.translation_group_id);
      savedRevision.current = snapshot;
      const unchanged = snapshot === revision.current;
      setDirty(!unchanged);
      setSaved(unchanged);
      if (!initial && unchanged) router.replace("/studio/posts/" + post.id);
      else if (unchanged) router.refresh();
    } catch (reason) { setFailure(describe(reason)); }
    finally { saving.current = false; setBusy(false); }
  }

  useEffect(() => { action.current = () => { void save(); }; });

  async function openPreview() {
    if (!editor.current || saving.current) return;
    setFailure("");
    try {
      const { content } = await studioRequest<{ content: Content }>("/posts/preview", jsonRequest("POST", { html: editor.current.getHTML() }));
      setPreview(content);
    } catch (reason) { setFailure(describe(reason)); }
  }
  function addTag() {
    const value = tag.trim();
    if (!value || tags.includes(value) || tags.length >= 30) return;
    setTags([...tags, value]);
    setTag("");
    mark();
  }
  function patchFaq(index: number, patch: Partial<Faq>) {
    setFaq(faq.map((item, position) => position === index ? { ...item, ...patch } : item));
    mark();
  }
  function moveFaq(index: number, shift: number) {
    const next = [...faq];
    [next[index], next[index + shift]] = [next[index + shift], next[index]];
    setFaq(next);
    mark();
  }
  return <div className="studio-editor-page">
    <header className="studio-editor-header">
      <div><Link className="studio-back text-link" href="/studio"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden />{t("posts")}</Link>
        <h1>{t(initial ? "editPost" : "newPost")}</h1></div>
      <div className="studio-editor-head-actions">
        <small role="status" className={saved ? "studio-success" : ""}>{t(busy ? "working" : saved ? "savedNow" : dirty ? "unsaved" : "ready")}</small>
        <button type="button" className="button" disabled={!ready || busy} onClick={openPreview}><Eye size={17} strokeWidth={1.75} aria-hidden />{t("preview")}</button>
        <button type="button" className="button primary" disabled={!ready || busy} onClick={save}><Save size={17} strokeWidth={1.75} aria-hidden />{t("save")}</button>
      </div>
      {failure && <p className="studio-error studio-editor-error" role="alert">{failure}</p>}
    </header>
    <div className="studio-editor-grid">
      <section className="studio-editor-paper">
        <label className="studio-field studio-title-field"><span>{t("title")}</span>
          <input value={title} maxLength={200} placeholder={t("titlePlaceholder")} disabled={busy} onChange={(event) => {
            const value = event.target.value;
            setTitle(value);
            if (!slugManual) setSlug(slugFromTitle(value));
            mark();
          }} />
        </label>
        <label className="studio-field studio-excerpt"><span>{t("excerpt")}</span>
          <textarea value={excerpt} maxLength={750} rows={2} placeholder={t("excerptPlaceholder")} disabled={busy}
            onChange={(event) => { setExcerpt(event.target.value); mark(); }} />
        </label>
        <WritingEditor initialHtml={initial?.content_html ?? ""} onEditor={onEditor} onChange={onChange} />
        <footer className="studio-word-count" aria-live="off">{t("writingStats", words)}</footer>
      </section>

      <aside className="studio-inspector" aria-label={t("inspector")}>
        <details open className="studio-inspector-group">
          <summary>{t("publication")}</summary>
          <div className="studio-inspector-fields">
            <label className="studio-field"><span>{t("status")}</span><select value={status} onChange={(e) => { setStatus(e.target.value as Post["status"]); mark(); }}>
              {statuses.map((value) => <option key={value} value={value}>{t("statuses." + value)}</option>)}
            </select></label>
            {status === "scheduled" && <label className="studio-field"><span>{t("scheduleUtc")}</span>
              <input type="datetime-local" value={published} onChange={(e) => { setPublished(e.target.value); mark(); }} /></label>}
            <label className="studio-toggle"><input type="checkbox" checked={highlight} onChange={(e) => { setHighlight(e.target.checked); mark(); }} />
              <span>{t("highlight")}</span></label>
          </div>
        </details>
        <details open className="studio-inspector-group">
          <summary>{t("details")}</summary>
          <div className="studio-inspector-fields">
            <div className="studio-inspector-columns">
              <label className="studio-field"><span>{t("language")}</span><select value={language} onChange={(e) => { setLanguage(e.target.value as Locale); mark(); }}>
                {locales.map((code) => <option key={code} value={code}>{code.toUpperCase()}</option>)}
              </select></label>
              <label className="studio-field"><span>{t("category")}</span><select value={category} onChange={(e) => { setCategory(e.target.value as Post["category"]); mark(); }}>
                {categories.map((value) => <option key={value} value={value}>{blog("categories." + value)}</option>)}
              </select></label>
            </div>
            <label className="studio-field"><span>{t("slug")}</span><input value={slug} maxLength={160} onChange={(e) => { setSlugManual(true); setSlug(e.target.value); mark(); }} /></label>
            <div className="studio-tags">
              {tags.map((value) => <button type="button" className="studio-chip" key={value} aria-label={t("removeTag", { tag: value })}
                onClick={() => { setTags(tags.filter((item) => item !== value)); mark(); }}>{value}<X size={13} strokeWidth={1.75} aria-hidden /></button>)}
            </div>
            <form className="studio-inline-form" onSubmit={(event) => { event.preventDefault(); addTag(); }}>
              <label className="studio-field"><span>{t("tags")}</span><input value={tag} maxLength={80} onChange={(e) => setTag(e.target.value)} /></label>
              <button className="button icon-button" type="submit" aria-label={t("addTag")} title={t("addTag")} disabled={!tag.trim()}>
                <Plus size={17} strokeWidth={1.75} aria-hidden /></button>
            </form>
          </div>
        </details>
        <details className="studio-inspector-group">
          <summary>{t("seo")}</summary>
          <div className="studio-inspector-fields">
            <label className="studio-field"><span>{t("metaTitle")} <small data-over={seoTitle.length > 60}>{seoTitle.length}/60</small></span>
              <input value={seoTitle} maxLength={160} onChange={(e) => { setSeoTitle(e.target.value); mark(); }} /></label>
            <label className="studio-field"><span>{t("metaDescription")} <small data-over={seo.length > 155}>{seo.length}/155</small></span>
              <textarea rows={3} value={seo} maxLength={320} onChange={(e) => { setSeo(e.target.value); mark(); }} /></label>
            <div className="studio-serp" aria-label={t("serp")}>
              <small>{site.origin}/{language}/blog/{slug}</small>
              <strong>{shareTitle.slice(0, 60) || t("titlePlaceholder")}{shareTitle.length > 60 && "…"}</strong>
              <p>{(seo || resolvedExcerpt).slice(0, 155)}{(seo || resolvedExcerpt).length > 155 && "…"}</p>
            </div>
          </div>
        </details>
        <details className="studio-inspector-group">
          <summary>{t("cover")}</summary>
          <div className="studio-inspector-fields">
            {coverUrl && <StudioThumbnail asset={{ public_url: coverUrl, alt_text: coverAlt }} />}
            <button className="button" type="button" onClick={() => setSelectCover(true)}><ImagePlus size={17} strokeWidth={1.75} aria-hidden />{t("selectImage")}</button>
            {coverUrl && <>
              <label className="studio-field"><span>{t("coverAlt")}</span>
                <input value={coverAlt} maxLength={250} onChange={(e) => { setCoverAlt(e.target.value); mark(); }} />
              </label>
              <button className="button studio-danger" type="button" onClick={() => { setCoverUrl(""); setCoverAlt(""); mark(); }}>{t("removeCover")}</button>
            </>}
          </div>
        </details>
        <details className="studio-inspector-group">
          <summary>{t("faq")}{faq.length ? " (" + faq.length + ")" : ""}</summary>
          <div className="studio-inspector-fields">
            {faq.map(({ question, answer }, index) => <div className="studio-faq-row" key={index}>
              <label className="studio-field"><span>{t("question")}</span><input value={question} maxLength={250} onChange={(event) => patchFaq(index, { question: event.target.value })} /></label>
              <label className="studio-field"><span>{t("answer")}</span><textarea rows={2} value={answer} maxLength={2000} onChange={(event) => patchFaq(index, { answer: event.target.value })} /></label>
              <div className="studio-actions">
                <button type="button" className="button icon-button" aria-label={t("moveUp")} disabled={index === 0} onClick={() => moveFaq(index, -1)}><ArrowUp size={16} strokeWidth={1.75} aria-hidden /></button>
                <button type="button" className="button icon-button" aria-label={t("moveDown")} disabled={index === faq.length - 1} onClick={() => moveFaq(index, 1)}><ArrowDown size={16} strokeWidth={1.75} aria-hidden /></button>
                <button type="button" className="button icon-button studio-danger" aria-label={t("removeFaq")} onClick={() => { setFaq(faq.filter((_, position) => position !== index)); mark(); }}><X size={16} strokeWidth={1.75} aria-hidden /></button>
              </div>
            </div>)}
            <button type="button" className="button" disabled={faq.length >= 30} onClick={() => { setFaq([...faq, { question: "", answer: "" }]); mark(); }}>
              <Plus size={16} strokeWidth={1.75} aria-hidden />{t("addFaq")}</button>
          </div>
        </details>
        <details className="studio-inspector-group">
          <summary>{t("translations")}</summary>
          <div className="studio-inspector-fields">
            <label className="studio-field"><span>{t("translationGroup")}</span>
              <input value={group} maxLength={36} placeholder={t("translationHint")} onChange={(e) => { setGroup(e.target.value); mark(); }} />
            </label>
            <div className="studio-translations">
              {locales.filter((code) => code !== language).map((code) => {
                const sibling = translations.find((item) => item.locale === code && item.translation_group_id === group);
                const label = code.toUpperCase();
                return sibling ? <Link className="studio-chip studio-linked" href={"/studio/posts/" + sibling.id}
                  key={code} title={sibling.title}>{t("editTranslation", { language: label })}</Link>
                  : group && <Link className="studio-chip studio-missing" href={"/studio/posts/new?locale=" + code + "&group=" + encodeURIComponent(group)} key={code}>
                    <Plus size={14} strokeWidth={1.75} aria-hidden />{t("createTranslation", { language: label })}</Link>;
              })}
            </div>
          </div>
        </details>
      </aside>
    </div>
    {selectCover && <MediaPicker onClose={() => setSelectCover(false)} onChoose={(asset) => {
      setCoverUrl(asset.public_url); setCoverAlt(asset.alt_text); setSelectCover(false); mark();
    }} />}
    {preview && <StudioDialog title={t("preview")} onClose={() => setPreview(undefined)} wide>
      <article className="studio-preview">
        <h2>{title || t("titlePlaceholder")}</h2>
        {resolvedExcerpt && <p>{resolvedExcerpt}</p>}
        {coverUrl && <StudioThumbnail asset={{ public_url: coverUrl, alt_text: coverAlt }} />}
        {!!preview.sections.length && <nav aria-label={blog("onPage")} className="studio-preview-index">
          <strong>{blog("onPage")}</strong>{preview.sections.map((section) => <a key={section.id} href={"#" + section.id}>{section.text}</a>)}
        </nav>}
        <ArticleBlocks content={preview} locale={language} codeLabel={blog("code")} downloadLabel={blog("download")} />
        {!!faq.length && <section className="faq"><h3>{t("faq")}</h3>{faq.map((entry, index) => <details key={index}>
          <summary>{entry.question}</summary><p>{entry.answer}</p>
        </details>)}</section>}
      </article>
    </StudioDialog>}
  </div>;
}
