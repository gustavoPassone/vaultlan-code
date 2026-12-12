"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { routing } from "@/i18n/routing";
import type { StudioPost, Translation } from "@/lib/posts-repo";
import { articlePath } from "@/lib/seo";
import { studioRequest, useStudioData, useStudioError } from "./client";
import { StudioDialog } from "./dialog";
import { StudioPagination } from "./pagination";

const pageSize = 20;
const statuses = ["draft", "published", "scheduled"] as const;
export type DashboardRows = { posts: StudioPost[]; translations: Translation[]; checkedAt: number };

export function StudioDashboard({ overview, initial }: { overview: string[][]; initial: DashboardRows }) {
  const t = useTranslations("Studio");
  const locale = useLocale();
  const router = useRouter();
  const describe = useStudioError();
  const [q, setQ] = useState("");
  const [language, setLanguage] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<StudioPost>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const search = useDeferredValue(q.trim());
  const query = new URLSearchParams({ limit: String(pageSize + 1), offset: String(page * pageSize) });
  if (language) query.set("locale", language);
  if (status) query.set("status", status);
  if (search) query.set("search", search);
  const { data, error, pending, refresh } = useStudioData("/posts?" + query, initial);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setFailure("");
    try {
      await studioRequest("/posts/" + deleting.id, { method: "DELETE" });
      if (data?.posts.length === 1 && page) setPage(page - 1);
      setDeleting(undefined);
      refresh();
      router.refresh();
    } catch (reason) { setFailure(describe(reason)); }
    finally { setBusy(false); }
  }

  return <>
    <header className="studio-heading">
      <div><h1>{t("posts")}</h1><p>{t("postsHint")}</p></div>
      <Link className="button primary" href="/studio/posts/new"><Plus size={17} strokeWidth={1.75} aria-hidden />{t("newPost")}</Link>
    </header>
    <dl className="studio-summary">{overview.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <section className="studio-surface">
      <div className="studio-filters">
        <label className="search-field"><Search size={17} strokeWidth={1.75} aria-hidden /><span className="sr-only">{t("search")}</span>
          <input type="search" value={q} maxLength={200} placeholder={t("search")} onChange={(event) => { setQ(event.target.value); setPage(0); }} />
        </label>
        <label className="studio-field studio-filter"><span>{t("language")}</span>
          <select value={language} onChange={(event) => { setLanguage(event.target.value); setPage(0); }}>
            <option value="">{t("allLanguages")}</option>
            {routing.locales.map((code) => <option key={code} value={code}>{t("languages." + code)}</option>)}
          </select>
        </label>
        <label className="studio-field studio-filter"><span>{t("status")}</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}>
            <option value="">{t("allStatuses")}</option>
            {statuses.map((value) => <option key={value} value={value}>{t("statuses." + value)}</option>)}
          </select>
        </label>
      </div>
      {!!error && <div className="studio-empty" role="alert">{describe(error)} <button className="button" onClick={refresh}>{t("retry")}</button></div>}
      {!error && !data && <p className="studio-empty" role="status">{t("loading")}</p>}
      {!error && data?.posts.length === 0 && <p className="studio-empty">{t("noPosts")}</p>}
      {data && data.posts.length > 0 && <div className="studio-table-wrap" role="region" aria-label={t("posts")} tabIndex={0} aria-busy={pending}>
        <table className="studio-table">
          <thead><tr>{["title", "translations", "status", "publishedAt", "actions"].map((key) => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
          <tbody>{data.posts.slice(0, pageSize).map((post) => <tr key={post.id}>
            <td><Link className="studio-row-title" href={"/studio/posts/" + post.id}>{post.title}</Link>
              <small className="studio-row-meta">{post.locale.toUpperCase()} · /{post.slug}</small></td>
            <td><div className="studio-translations">{["pt", "en", "es"].map((language) => {
              const sibling = data.translations.find((item) => item.locale === language && item.translation_group_id === post.translation_group_id);
              const label = language.toUpperCase();
              return <Link className={sibling ? "studio-chip studio-linked" : "studio-chip studio-missing"} key={language}
                title={t(sibling ? "editTranslation" : "createTranslation", { language: label })}
                aria-label={t(sibling ? "editTranslation" : "createTranslation", { language: label })}
                href={sibling ? "/studio/posts/" + sibling.id : "/studio/posts/new?locale=" + language + "&group=" + post.translation_group_id}>
                {!sibling && <Plus size={12} strokeWidth={1.75} aria-hidden />}{label}
              </Link>;
            })}</div></td>
            <td><span className="studio-chip" data-status={post.status}>{t("statuses." + post.status)}</span>
              {!!post.highlight_in_apps && <small className="studio-row-meta">{t("inApps")}</small>}</td>
            <td>{post.published_at ? date.format(new Date(post.published_at)) : <span aria-label={t("noDate")}>—</span>}</td>
            <td><div className="studio-actions">
              <Link className="button icon-button" href={"/studio/posts/" + post.id} title={t("edit")} aria-label={t("edit")}><Pencil size={16} strokeWidth={1.75} aria-hidden /></Link>
              {post.status !== "draft" && post.published_at && new Date(post.published_at).getTime() <= data.checkedAt &&
                <Link className="button icon-button" href={articlePath(post.locale, post.slug)} target="_blank" rel="noopener noreferrer"
                  title={t("openPost")} aria-label={t("openPost")}><ArrowUpRight size={17} strokeWidth={1.75} aria-hidden /></Link>}
              <button className="button icon-button studio-danger" title={t("delete")} aria-label={t("delete")}
                onClick={() => { setFailure(""); setDeleting(post); }}><Trash2 size={16} strokeWidth={1.75} aria-hidden /></button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    <StudioPagination page={page} setPage={setPage} hasMore={(data?.posts.length ?? 0) > pageSize} pending={pending} />
    {deleting && <StudioDialog title={t("deletePost")} onClose={() => { if (!busy) setDeleting(undefined); }}>
      <p>{t("deletePostHint", { title: deleting.title })}</p>
      {failure && <p role="alert" className="studio-error">{failure}</p>}
      <div className="studio-dialog-actions"><button className="button" disabled={busy} onClick={() => setDeleting(undefined)}>{t("cancel")}</button>
        <button className="button studio-destructive" disabled={busy} onClick={remove}>{t(busy ? "working" : "delete")}</button></div>
    </StudioDialog>}
  </>;
}
