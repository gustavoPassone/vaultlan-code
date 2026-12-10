import { invoke, isTauri } from "@tauri-apps/api/core";
import { ArrowUpRight, BookOpen, ChevronDown, Clipboard, FileUp, Link2, Newspaper, Radio, RefreshCw, Search, Shield, Wrench, CircleHelp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { siteLanguage, type Blog, type FeedLocale } from "./blog";

function SiteAction({ href, children, className = "editorial-link" }: { href: string; children: React.ReactNode; className?: string }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  return <>
    <a className={className} href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => {
      if (!isTauri()) return;
      event.preventDefault();
      setFailed(false);
      void invoke("open_site", { url: href }).catch(() => setFailed(true));
    }}>
      {children}<ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
    </a>
    {failed && <span role="alert" className="editorial-error">{t("phase4.linkError")}</span>}
  </>;
}

const guides = [
  ["getting-started", Link2], ["notifications", BookOpen], ["clipboard-and-links", Clipboard],
  ["file-transfer", FileUp], ["media-and-remote", Radio], ["privacy-and-security", Shield], ["troubleshooting", Wrench],
] as const;

function loose(text: string) { return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(); }

export function Documentation({ locale }: { locale: FeedLocale }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string>();
  const [animate, setAnimate] = useState(false);
  const reduced = useReducedMotion();
  const terms = loose(query).trim().split(/\s+/).filter(Boolean);
  const base = `https://vaultlan.com/${siteLanguage(locale)}/docs`;
  const rows = guides.map(([slug, Icon]) => {
    const key = `phase4.guides.${slug}`;
    const title = t(`${key}.title`);
    const steps = t(`${key}.steps`, { returnObjects: true }) as string[];
    return { slug, Icon, title, steps };
  }).filter((guide) => {
    const body = loose([guide.title, ...guide.steps].join(" "));
    return terms.every((term) => body.includes(term));
  });

  return <section className="lan-area editorial">
    <SiteAction href={base}>{t("phase4.guideLink")}</SiteAction>
    <label className="editorial-search">
      <Search size={18} strokeWidth={1.75} aria-hidden="true" />
      <input type="search" aria-label={t("phase4.search")} placeholder={t("phase4.search")} value={query}
        onChange={(event) => setQuery(event.currentTarget.value)} />
    </label>
    {rows.length === 0 && <p role="status" className="editorial-empty">{t("phase4.guidesEmpty")}</p>}
    <div className="guide-list">
      {rows.map(({ slug, Icon, title, steps }) => {
        const expanded = open === slug;
        const panel = `guide-${slug}`;
        return <div key={slug} className="guide">
          <h2>
            <button type="button" className="guide-trigger" aria-expanded={expanded} aria-controls={panel}
              onClick={(event) => { setAnimate(event.detail > 0); setOpen(expanded ? undefined : slug); }}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{title}</span>
              <ChevronDown className="guide-chevron" size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </h2>
          <div id={panel} inert={!expanded}>
            <AnimatePresence initial={false}>
              {expanded && <motion.div className="guide-reveal"
                initial={animate && !reduced ? { height: 0, opacity: 0 } : false}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0, transition: { duration: animate && !reduced ? .15 : 0 } }}
                transition={{ duration: animate && !reduced ? .18 : 0, ease: [0.22, 1, 0.36, 1] }}>
                <div className="guide-copy">
                  {steps.map((step) => <p key={step}>{step}</p>)}
                  <SiteAction href={`${base}/${slug}`}>{t("phase4.guideLink")}</SiteAction>
                </div>
              </motion.div>}
            </AnimatePresence>
          </div>
        </div>;
      })}
    </div>
  </section>;
}

const filters = ["all", "productivity", "security", "platforms", "updates"] as const;
type Filter = (typeof filters)[number];
function category(name: string): Exclude<Filter, "all"> | "other" {
  switch (loose(name).trim().replace(/\s*(?:&|\+| e | y | and )\s*/g, " ")) {
    case "productivity": case "produtividade": case "productividad": return "productivity";
    case "security": case "seguranca": case "seguridad": return "security";
    case "windows android": case "platforms": return "platforms";
    case "updates": case "atualizacoes": case "actualizaciones": return "updates";
    default: return "other";
  }
}

export function BlogPage({ locale, blog }: { locale: FeedLocale; blog: Blog }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [turn, setTurn] = useState(false);
  const posts = blog.feed?.posts ?? [];
  const results = filter === "all" ? posts : posts.filter((post) => category(post.category) === filter);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  function refresh(pointer: boolean) {
    setTurn(pointer);
    void blog.refresh(true);
  }

  return <section className="lan-area editorial" aria-busy={blog.busy}>
    {(blog.feed || blog.busy) && <div className="editorial-toolbar">
      {posts.length > 0 && <div className="editorial-filters" role="group" aria-label={t("phase4.categories")}>
        {filters.map((value) => <button key={value} className="editorial-chip" type="button" aria-pressed={filter === value}
          onClick={() => setFilter(value)}>{t(`phase4.${value}`)}</button>)}
      </div>}
      <button className="lan-button" type="button" disabled={blog.busy} onClick={(event) => refresh(event.detail > 0)}>
        <RefreshCw className={blog.busy && turn ? "editorial-refresh" : undefined} size={16} strokeWidth={1.75} aria-hidden="true" />
        {t("phase4.refresh")}
      </button>
    </div>}
    {blog.offline && blog.feed && <p className="editorial-status" role="status">{t("phase4.offline")}</p>}
    {blog.failed && <p className="editorial-error" role="alert">{t("phase4.refreshError")}</p>}
    {results.length === 0 && (!blog.busy || blog.feed) && <div className="editorial-empty">
      <p>{t(!blog.feed && blog.offline ? "phase4.offlineEmpty" : filter !== "all" && posts.length ? "phase4.filteredEmpty" : "phase4.empty")}</p>
      {!blog.feed && <div className="editorial-toolbar">
        <button type="button" className="lan-button" disabled={blog.busy} onClick={(event) => refresh(event.detail > 0)}>{t("phase4.retry")}</button>
        <SiteAction href="https://vaultlan.com/">{t("phase4.visit")}</SiteAction>
      </div>}
    </div>}
    {results.length > 0 && <ul className="editorial-posts">
      {results.map((post) => <li key={post.id} className="editorial-post">
        <div className="post-art" aria-hidden="true">{category(post.category) === "security"
          ? <Shield size={30} strokeWidth={1.5} /> : <Newspaper size={30} strokeWidth={1.5} />}</div>
        <div className="post-copy">
          <div className="post-meta">
            <span>{t(`phase4.${category(post.category)}`)}</span>
            <time dateTime={post.publishedAt}>{format.format(new Date(post.publishedAt))}</time>
          </div>
          <h2>{post.title}</h2>
          <p className="post-excerpt">{post.excerpt}</p>
          <SiteAction href={post.url}>{t("phase4.read")}</SiteAction>
        </div>
      </li>)}
    </ul>}
    <aside className="editorial-newsletter">
      <BookOpen size={20} strokeWidth={1.75} aria-hidden="true" />
      <div>
        <h2>{t("phase4.newsletter")}</h2>
        <p>{t("phase4.newsletterCopy")}</p>
        <SiteAction href={`https://vaultlan.com/${siteLanguage(locale)}/newsletter`}>{t("phase4.subscribe")}</SiteAction>
      </div>
    </aside>
  </section>;
}

export function BlogDashboard({ blog, open }: { blog: Blog; open: () => void }) {
  const { t } = useTranslation();
  const posts = blog.feed?.posts.slice(0, 3) ?? [];
  return <section className="lan-area lan-card blog-widget">
    <div className="editorial-toolbar">
      <h2>{t("phase4.latest")}</h2>
      <button type="button" className="editorial-link" onClick={open}>{t("phase4.viewAll")}</button>
    </div>
    {posts.length ? <ul>{posts.map((post) => <li key={post.id}><SiteAction href={post.url}>{post.title}</SiteAction></li>)}</ul>
      : <p className="lan-empty"><CircleHelp size={17} strokeWidth={1.75} aria-hidden="true" />{t(blog.offline ? "phase4.offline" : "phase4.empty")}</p>}
  </section>;
}
