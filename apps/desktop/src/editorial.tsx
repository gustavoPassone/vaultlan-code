import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  CircleHelp,
  Clipboard,
  FileUp,
  Link2,
  Mail,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  Shield,
  Wrench,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { siteLanguage, type Blog, type FeedLocale } from "./blog";
import { Badge, Button, Card, Input, useToast } from "./components/ui";

function SiteAction({ href, children, className = "vault-link" }: { href: string; children: ReactNode; className?: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        if (!isTauri()) return;
        event.preventDefault();
        void invoke("open_site", { url: href }).catch(() => {
          toast.error(t("phase4.linkError"));
        });
      }}
    >
      <span>{children}</span>
      <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
    </a>
  );
}

const guides = [
  ["getting-started", Link2],
  ["notifications", BookOpen],
  ["clipboard-and-links", Clipboard],
  ["file-transfer", FileUp],
  ["media-and-remote", Radio],
  ["privacy-and-security", Shield],
  ["troubleshooting", Wrench],
] as const;

function loose(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

export function Documentation({ locale }: { locale: FeedLocale }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string>("getting-started");
  const [animate, setAnimate] = useState(false);
  const reduced = useReducedMotion();
  const terms = loose(query).trim().split(/\s+/).filter(Boolean);
  const base = `https://vaultlan.com/${siteLanguage(locale)}/docs`;

  const rows = guides
    .map(([slug, Icon]) => {
      const key = `phase4.guides.${slug}`;
      const title = t(`${key}.title`);
      const steps = t(`${key}.steps`, { returnObjects: true }) as string[];
      return { slug, Icon, title, steps };
    })
    .filter((guide) => {
      const body = loose([guide.title, ...guide.steps].join(" "));
      return terms.every((term) => body.includes(term));
    });

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          type="search"
          aria-label={t("phase4.search")}
          placeholder={t("ui.searchDocsPlaceholder")}
          value={query}
          leadingIcon={<Search size={15} strokeWidth={1.75} />}
          className="flex-1 sm:max-w-md"
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <SiteAction href={base}>{t("phase4.guideLink")}</SiteAction>
      </div>

      {rows.length === 0 ? (
        <Card>
          <p role="status" className="m-0 text-[0.875rem] text-[var(--text-secondary)]">
            {t("phase4.guidesEmpty")}
          </p>
        </Card>
      ) : (
        <div className="grid gap-2.5">
          {rows.map(({ slug, Icon, title, steps }) => {
            const expanded = open === slug;
            const panel = `guide-${slug}`;
            return (
              <div
                key={slug}
                data-bento-card=""
                className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]"
              >
                <h2 className="m-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panel}
                    onClick={(event) => {
                      setAnimate(event.detail > 0);
                      setOpen(expanded ? "" : slug);
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--bg-elevated)]"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                        expanded
                          ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <Icon size={16} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1 font-[var(--font-display)] text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                      {title}
                    </span>
                    <ChevronDown
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className={`shrink-0 text-[var(--text-secondary)] transition-transform duration-180 ${
                        expanded ? "rotate-180 text-[var(--accent-primary)]" : ""
                      }`}
                    />
                  </button>
                </h2>

                <div id={panel} inert={!expanded}>
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        className="overflow-hidden"
                        initial={animate && !reduced ? { height: 0, opacity: 0 } : false}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{
                          height: 0,
                          opacity: 0,
                          transition: { duration: animate && !reduced ? 0.14 : 0 },
                        }}
                        transition={{
                          duration: animate && !reduced ? 0.18 : 0,
                          ease: [0.23, 1, 0.32, 1],
                        }}
                      >
                        <div className="grid gap-3 border-t border-[var(--border-hairline)] px-4 pt-3.5 pb-4">
                          {steps.map((step, index) => (
                            <div key={step} className="flex items-start gap-2.5">
                              <span className="font-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[0.71875rem] font-semibold text-[var(--text-secondary)]">
                                {index + 1}
                              </span>
                              <p className="m-0 max-w-[65ch] text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
                                {step}
                              </p>
                            </div>
                          ))}
                          <div className="pt-1 pl-7">
                            <SiteAction href={`${base}/${slug}`}>{t("phase4.guideLink")}</SiteAction>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const filters = ["all", "productivity", "security", "platforms", "updates"] as const;
type Filter = (typeof filters)[number];

function category(name: string): Exclude<Filter, "all"> | "other" {
  switch (loose(name).trim().replace(/\s*(?:&|\+| e | y | and )\s*/g, " ")) {
    case "productivity":
    case "produtividade":
    case "productividad":
      return "productivity";
    case "security":
    case "seguranca":
    case "seguridad":
      return "security";
    case "windows android":
    case "platforms":
      return "platforms";
    case "updates":
    case "atualizacoes":
    case "actualizaciones":
      return "updates";
    default:
      return "other";
  }
}

export function BlogPage({ locale, blog }: { locale: FeedLocale; blog: Blog }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const posts = blog.feed?.posts ?? [];
  const results = filter === "all" ? posts : posts.filter((post) => category(post.category) === filter);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="grid gap-4" aria-busy={blog.busy}>
      {(blog.feed || blog.busy) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {posts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("phase4.categories")}>
              {filters.map((value) => {
                const active = filter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(value)}
                    className={`min-h-8 cursor-pointer rounded-lg border px-3 py-1 text-[0.8125rem] font-medium transition-colors duration-140 ${
                      active
                        ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)] font-semibold"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {t(`phase4.${value}`)}
                  </button>
                );
              })}
            </div>
          ) : (
            <span />
          )}

          <Button variant="secondary" size="sm" disabled={blog.busy} onClick={() => void blog.refresh(true)}>
            <RefreshCw
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className={blog.busy ? "animate-spin" : undefined}
            />
            {t("phase4.refresh")}
          </Button>
        </div>
      )}

      {blog.offline && blog.feed && (
        <div role="status" className="flex items-center gap-2 text-[0.8125rem] text-[var(--text-secondary)]">
          <Badge variant="warning" dot>
            {t("phase4.offline")}
          </Badge>
        </div>
      )}
      {blog.failed && (
        <p
          role="alert"
          className="m-0 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-subtle)] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[var(--status-error)]"
        >
          {t("phase4.refreshError")}
        </p>
      )}

      {results.length === 0 && (!blog.busy || blog.feed) && (
        <Card>
          <div className="flex flex-col items-start gap-3">
            <p className="m-0 text-[0.875rem] text-[var(--text-secondary)]">
              {t(
                !blog.feed && blog.offline
                  ? "phase4.offlineEmpty"
                  : filter !== "all" && posts.length
                    ? "phase4.filteredEmpty"
                    : "phase4.empty",
              )}
            </p>
            {!blog.feed && (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" size="sm" disabled={blog.busy} onClick={() => void blog.refresh(true)}>
                  {t("phase4.retry")}
                </Button>
                <SiteAction href="https://vaultlan.com/">{t("phase4.visit")}</SiteAction>
              </div>
            )}
          </div>
        </Card>
      )}

      {results.length > 0 && (
        <ul className="grid list-none gap-3 p-0">
          {results.map((post) => {
            const cat = category(post.category);
            return (
              <li key={post.id}>
                <Card>
                  <div className="flex items-start gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                    >
                      {cat === "security" ? <Shield size={20} strokeWidth={1.6} /> : <Newspaper size={20} strokeWidth={1.6} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="accent">{t(`phase4.${cat}`)}</Badge>
                        <time
                          className="font-tabular text-[0.75rem] text-[var(--text-muted)]"
                          dateTime={post.publishedAt}
                        >
                          {format.format(new Date(post.publishedAt))}
                        </time>
                      </div>
                      <h2 className="mt-2 mb-0 font-[var(--font-display)] text-[1rem] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                        {post.title}
                      </h2>
                      <p className="mt-1 mb-2.5 line-clamp-2 text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]">
                        {post.excerpt}
                      </p>
                      <SiteAction href={post.url}>{t("phase4.read")}</SiteAction>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <Card
        title={t("phase4.newsletter")}
        description={t("phase4.newsletterCopy")}
        icon={<Mail size={17} strokeWidth={1.75} />}
      >
        <SiteAction href={`https://vaultlan.com/${siteLanguage(locale)}/newsletter`}>{t("phase4.subscribe")}</SiteAction>
      </Card>
    </div>
  );
}

export function BlogDashboard({ blog, open }: { blog: Blog; open: () => void }) {
  const { t } = useTranslation();
  const posts = blog.feed?.posts.slice(0, 3) ?? [];

  return (
    <Card
      title={t("phase4.latest")}
      icon={<Newspaper size={17} strokeWidth={1.75} />}
      action={
        <Button variant="ghost" size="sm" onClick={open}>
          {t("phase4.viewAll")}
        </Button>
      }
    >
      {posts.length > 0 ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {posts.map((post) => (
            <li
              key={post.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 transition-colors duration-140 hover:border-[var(--border-strong)]"
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  {t(`phase4.${category(post.category)}`)}
                </span>
              </div>
              <SiteAction href={post.url} className="vault-link text-[0.84375rem] text-[var(--text-primary)]">
                {post.title}
              </SiteAction>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3 text-[0.8125rem] text-[var(--text-secondary)]">
          <CircleHelp size={16} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <span>{t(blog.offline ? "phase4.offline" : "phase4.empty")}</span>
        </div>
      )}
    </Card>
  );
}
