"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Download, Trash2 } from "lucide-react";
import type { Subscriber } from "@/lib/studio-subscribers";
import type { Locale } from "@/lib/seo";
import { studioRequest, useStudioData, useStudioError } from "./client";
import { StudioDialog } from "./dialog";
import { StudioPagination } from "./pagination";

const limit = 20;
const locales = ["pt", "en", "es"] as const;
export function StudioSubscribers() {
  const t = useTranslations("Studio");
  const locale = useLocale();
  const describe = useStudioError();
  const [language, setLanguage] = useState("");
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<Subscriber>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const query = new URLSearchParams({ limit: String(limit + 1), offset: String(page * limit) });
  if (language) query.set("locale", language);
  const { data, error, pending, refresh } = useStudioData<{ subscribers: Subscriber[]; locales: Record<Locale, number>; total: number }>("/subscribers?" + query);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const numbers = new Intl.NumberFormat(locale);
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setFailure("");
    try {
      await studioRequest("/subscribers/" + deleting.id, { method: "DELETE" });
      if (data?.subscribers.length === 1 && page) setPage(page - 1);
      setDeleting(undefined);
      refresh();
    } catch (reason) { setFailure(describe(reason)); }
    finally { setBusy(false); }
  }
  return <>
    <header className="studio-heading"><div><h1>{t("newsletter")}</h1><p>{t("newsletterHint")}</p></div>
      <a className="button primary" href={"/api/studio/subscribers/export" + (language ? "?locale=" + language : "")}>
        <Download size={17} strokeWidth={1.75} aria-hidden />{t("exportCsv")}
      </a>
    </header>
    <dl className="studio-summary">
      <div><dt>{t("total")}</dt><dd>{data ? numbers.format(data.total) : "—"}</dd></div>
      {locales.map((code) => <div key={code}><dt>{t("languages." + code)}</dt><dd>{data ? numbers.format(data.locales[code]) : "—"}</dd></div>)}
    </dl>
    <section className="studio-surface">
      <div className="studio-filters"><label className="studio-field studio-filter"><span>{t("language")}</span>
        <select value={language} onChange={(event) => { setLanguage(event.target.value); setPage(0); }}>
          <option value="">{t("allLanguages")}</option>
          {locales.map((code) => <option key={code} value={code}>{t("languages." + code)}</option>)}
        </select>
      </label></div>
      {!error && !data && <p className="studio-empty" role="status">{t("loading")}</p>}
      {!!error && <p className="studio-empty studio-error" role="alert">{describe(error)} <button className="button" onClick={refresh}>{t("retry")}</button></p>}
      {data?.subscribers.length === 0 && <p className="studio-empty">{t("noSubscribers")}</p>}
      {!!data?.subscribers.length && <div className="studio-table-wrap" role="region" aria-label={t("newsletter")} tabIndex={0} aria-busy={pending}>
        <table className="studio-table"><thead><tr>{["email", "language", "subscribedAt", "actions"].map((key) => <th scope="col" key={key}>{t(key)}</th>)}</tr></thead>
          <tbody>{data.subscribers.slice(0, limit).map((row) => <tr key={row.id}>
            <td className="studio-row-title">{row.email}</td><td>{row.locale.toUpperCase()}</td><td>{date.format(new Date(row.created_at))}</td>
            <td><button className="button icon-button studio-danger" aria-label={t("remove")} title={t("remove")}
              onClick={() => { setFailure(""); setDeleting(row); }}><Trash2 size={16} strokeWidth={1.75} aria-hidden /></button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
    <StudioPagination page={page} setPage={setPage} hasMore={(data?.subscribers.length ?? 0) > limit} pending={pending} />
    {deleting && <StudioDialog title={t("removeSubscriber")} onClose={() => { if (!busy) setDeleting(undefined); }}>
      <p>{t("removeSubscriberHint", { email: deleting.email })}</p>
      {failure && <p className="studio-error" role="alert">{failure}</p>}
      <div className="studio-dialog-actions"><button className="button" disabled={busy} onClick={() => setDeleting(undefined)}>{t("cancel")}</button>
        <button className="button studio-destructive" disabled={busy} onClick={remove}>{t(busy ? "working" : "remove")}</button></div>
    </StudioDialog>}
  </>;
}
