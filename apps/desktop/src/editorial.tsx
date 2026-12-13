import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Clipboard,
  FileUp,
  Lightbulb,
  Link2,
  Mail,
  Newspaper,
  Radio,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Wrench,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { siteLanguage, type Blog, type FeedLocale } from "./blog";
import { getUserDocs, type DocIconName } from "./docs";
import { Badge, Button, Input, InsetGroup, SectionHeading, useToast } from "./components/ui";

function SiteAction({
  href,
  children,
  className = "vault-link",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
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

const docIcons: Record<DocIconName, typeof Link2> = {
  link: Link2,
  bell: Bell,
  clipboard: Clipboard,
  "file-up": FileUp,
  radio: Radio,
  shield: Shield,
  wrench: Wrench,
  sparkles: Sparkles,
};

function loose(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

// Clean Inset Grouped Accordion powered by master docs/USER_DOCS.json (100% offline!)
export function Documentation({ locale }: { locale: FeedLocale }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string>("getting-started");
  const [animate, setAnimate] = useState(false);
  const reduced = useReducedMotion();
  const terms = loose(query).trim().split(/\s+/).filter(Boolean);
  const base = `https://vaultlan.com/${siteLanguage(locale)}/docs`;

  const rows = getUserDocs(locale).filter((guide) => {
    const body = loose(
      [
        guide.title,
        guide.description,
        ...guide.sections.flatMap((section) => [section.heading, section.body]),
        guide.tip,
      ].join(" "),
    );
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
        <p role="status" className="m-0 py-6 text-[0.875rem] text-[var(--text-secondary)]">
          {t("phase4.guidesEmpty")}
        </p>
      ) : (
        <InsetGroup className="divide-y divide-[var(--divider-subtle)]">
          {rows.map((guide) => {
            const Icon = docIcons[guide.icon] ?? Link2;
            const TipIcon = guide.caution ? CircleAlert : Lightbulb;
            const expanded = open === guide.slug;
            const panel = `guide-${guide.slug}`;
            return (
              <div key={guide.slug}>
                <h2 className="m-0">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panel}
                    onClick={(event) => {
                      setAnimate(event.detail > 0);
                      setOpen(expanded ? "" : guide.slug);
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-3.5 text-left transition-colors duration-140 hover:bg-[var(--bg-elevated)]"
                  >
                    <Icon
                      size={16}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className={`shrink-0 ${expanded ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block font-[var(--font-display)] text-[0.9375rem] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                        {guide.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[0.78125rem] text-[var(--text-secondary)]">
                        {guide.description}
                      </span>
                    </div>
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
                        <div className="grid gap-3.5 px-4 pt-1 pb-4 pl-11">
                          {guide.sections.map((section, index) => (
                            <div key={section.id} className="flex items-start gap-2.5">
                              <span className="font-tabular mt-0.5 text-[0.75rem] font-semibold text-[var(--accent-text)]">
                                {index + 1}.
                              </span>
                              <div className="grid gap-0.5">
                                <h3 className="m-0 font-[var(--font-display)] text-[0.875rem] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                                  {section.heading}
                                </h3>
                                <p className="m-0 max-w-[65ch] text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]">
                                  {section.body}
                                </p>
                              </div>
                            </div>
                          ))}

                          {guide.tip && (
                            <div className="mt-0.5 flex items-start gap-2.5 border-l-2 border-[var(--accent-primary)] pl-3 py-0.5">
                              <TipIcon
                                size={15}
                                strokeWidth={1.75}
                                aria-hidden="true"
                                className={`mt-0.5 shrink-0 ${
                                  guide.caution ? "text-[var(--status-warning)]" : "text-[var(--accent-primary)]"
                                }`}
                              />
                              <p className="m-0 max-w-[62ch] text-[0.8125rem] leading-relaxed text-[var(--text-secondary)]">
                                {guide.tip}
                              </p>
                            </div>
                          )}

                          <div className="pt-1">
                            <SiteAction href={`${base}/${guide.slug}`}>{t("phase4.guideLink")}</SiteAction>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </InsetGroup>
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

// Editorial List with clean 1px horizontal dividers (zero card-per-post boxes!)
export function BlogPage({ locale, blog }: { locale: FeedLocale; blog: Blog }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const posts = blog.feed?.posts ?? [];
  const results = filter === "all" ? posts : posts.filter((post) => category(post.category) === filter);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="grid gap-5" aria-busy={blog.busy}>
      {(blog.feed || blog.busy) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider-subtle)] pb-3">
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
                        : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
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
        <p role="alert" className="m-0 text-[0.8125rem] font-medium text-[var(--status-error)]">
          {t("phase4.refreshError")}
        </p>
      )}

      {results.length === 0 && (!blog.busy || blog.feed) && (
        <div className="grid gap-3 py-6">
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
      )}

      {results.length > 0 && (
        <ul className="m-0 grid list-none divide-y divide-[var(--divider-subtle)] p-0">
          {results.map((post) => {
            const cat = category(post.category);
            return (
              <li key={post.id} className="py-4 first:pt-1">
                <div className="flex flex-wrap items-center gap-2.5 text-[0.75rem]">
                  <span className="font-semibold text-[var(--accent-text)]">{t(`phase4.${cat}`)}</span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <time className="font-tabular text-[var(--text-muted)]" dateTime={post.publishedAt}>
                    {format.format(new Date(post.publishedAt))}
                  </time>
                </div>
                <h2 className="mt-1.5 mb-0 font-[var(--font-display)] text-[1.0625rem] font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                  {post.title}
                </h2>
                <p className="mt-1 mb-2.5 max-w-[65ch] line-clamp-2 text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
                  {post.excerpt}
                </p>
                <SiteAction href={post.url}>{t("phase4.read")}</SiteAction>
              </li>
            );
          })}
        </ul>
      )}

      <aside className="flex items-start gap-3 border-t border-[var(--divider-subtle)] pt-5">
        <Mail size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
        <div>
          <h2 className="m-0 font-[var(--font-display)] text-[0.9375rem] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            {t("phase4.newsletter")}
          </h2>
          <p className="mt-1 mb-2 text-[0.8125rem] text-[var(--text-secondary)]">{t("phase4.newsletterCopy")}</p>
          <SiteAction href={`https://vaultlan.com/${siteLanguage(locale)}/newsletter`}>{t("phase4.subscribe")}</SiteAction>
        </div>
      </aside>
    </div>
  );
}

// Dashboard Editorial Blog List (NO closed card boxes around posts or offline notice!)
export function BlogDashboard({ blog, open }: { blog: Blog; open: () => void }) {
  const { t } = useTranslation();
  const posts = blog.feed?.posts.slice(0, 3) ?? [];

  return (
    <section aria-label={t("phase4.latest")}>
      <SectionHeading
        title={t("phase4.latest")}
        icon={<Newspaper size={16} strokeWidth={1.75} />}
        action={
          <Button variant="ghost" size="sm" onClick={open}>
            {t("phase4.viewAll")}
          </Button>
        }
      />
      {posts.length > 0 ? (
        <ul className="m-0 grid list-none divide-y divide-[var(--divider-subtle)] border-t border-[var(--divider-subtle)] p-0">
          {posts.map((post) => (
            <li key={post.id} className="py-2.5">
              <span className="mb-0.5 block text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                {t(`phase4.${category(post.category)}`)}
              </span>
              <SiteAction href={post.url} className="vault-link text-[0.875rem] font-medium text-[var(--text-primary)]">
                {post.title}
              </SiteAction>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center gap-2 border-t border-[var(--divider-subtle)] py-3 text-[0.8125rem] text-[var(--text-muted)]">
          <CircleHelp size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
          <span>{t(blog.offline ? "phase4.offline" : "phase4.empty")}</span>
        </div>
      )}
    </section>
  );
}
