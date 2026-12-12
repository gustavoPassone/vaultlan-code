"use client";

import { useState } from "react";
import { Upload, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { MediaAsset } from "@/lib/media-repo";
import { CopyButton } from "@/components/copy-button";
import { ImageUpload, StudioThumbnail } from "./images";
import { StudioDialog } from "./dialog";
import { StudioPagination } from "./pagination";
import { jsonRequest, studioRequest, StudioRequestError, useStudioData, useStudioError } from "./client";

const quota = 10_000_000_000;
const limit = 20;

function MediaCard({ asset, onDelete }: { asset: MediaAsset; onDelete: () => void }) {
  const t = useTranslations("Studio");
  const locale = useLocale();
  const describe = useStudioError();
  const [alt, setAlt] = useState(asset.alt_text);
  const [saved, setSaved] = useState(asset.alt_text);
  const [status, setStatus] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState("");
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const href = asset.public_url.startsWith("/") && typeof window !== "undefined" ? window.location.origin + asset.public_url : asset.public_url;
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setStatus("busy");
    setError("");
    try {
      const { media } = await studioRequest<{ media: MediaAsset }>("/media/" + asset.id, jsonRequest("PATCH", { alt_text: alt }));
      setSaved(media.alt_text);
      setStatus("saved");
    } catch (reason) { setError(describe(reason)); setStatus("idle"); }
  }
  return <article className="studio-media-card">
    <StudioThumbnail asset={{ ...asset, alt_text: saved }} />
    <div>
      <h2>{asset.file_name}</h2>
      <p>{t("imageSize", { size: numbers.format(asset.size_bytes / 1024) })}
        {asset.width && asset.height ? " · " + asset.width + " × " + asset.height : ""}</p>
      <form onSubmit={save}><label className="studio-field"><span>{t("altText")}</span>
        <input maxLength={250} value={alt} onChange={(event) => { setAlt(event.target.value); setStatus("idle"); }} disabled={status === "busy"} />
      </label>
      <button type="submit" className="button small" disabled={status === "busy" || saved === alt}>{t("saveAlt")}</button>
      {status === "saved" && <small role="status" className="studio-success">{t("savedNow")}</small>}
      </form>
      {error && <p className="studio-error" role="alert">{error}</p>}
      <div className="studio-actions"><CopyButton text={href} label={t("copyUrl")} />
        <button className="button icon-button studio-danger" aria-label={t("delete")} title={t("delete")} onClick={onDelete}><Trash2 size={16} strokeWidth={1.75} aria-hidden /></button>
      </div>
    </div>
  </article>;
}

export function StudioMedia() {
  const t = useTranslations("Studio");
  const locale = useLocale();
  const describe = useStudioError();
  const [page, setPage] = useState(0);
  const [uploads, setUploads] = useState(false);
  const [deleting, setDeleting] = useState<MediaAsset>();
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const { data, error, pending, refresh } = useStudioData<{ media: MediaAsset[]; totalBytes: number; totalCount: number }>(
    "/media?limit=" + (limit + 1) + "&offset=" + page * limit);
  const usage = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format((data?.totalBytes ?? 0) / 1_000_000_000);
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setFailure("");
    try {
      await studioRequest("/media/" + deleting.id + (force ? "?force=true" : ""), { method: "DELETE" });
      if (data?.media.length === 1 && page) setPage(page - 1);
      setDeleting(undefined);
      refresh();
    } catch (reason) {
      if (reason instanceof StudioRequestError && reason.code === "MEDIA_IN_USE") setForce(true);
      else setFailure(describe(reason));
    } finally { setBusy(false); }
  }

  return <>
    <header className="studio-heading"><div><h1>{t("media")}</h1><p>{t("mediaHint")}</p></div>
      <button className="button primary" onClick={() => setUploads(!uploads)} aria-expanded={uploads} aria-controls="studio-upload-section">
        <Upload size={17} strokeWidth={1.75} aria-hidden />{t("upload")}
      </button>
    </header>
    <div className="studio-quota studio-surface">
      <div><strong>{t("storage")}</strong><span>{data ? t("quotaValue", { used: usage }) : "—"}</span></div>
      <progress max={quota} value={Math.min(quota, data?.totalBytes ?? 0)} aria-label={t("storage")} />
      {data && <small>{t("assets", { count: data.totalCount })}</small>}
    </div>
    <section id="studio-upload-section" className="studio-surface studio-upload-panel" hidden={!uploads}>
      {uploads && <ImageUpload multiple onUploaded={refresh} />}
    </section>
    {!error && !data && <p className="studio-empty" role="status">{t("loading")}</p>}
    {error && <p className="studio-empty studio-error" role="alert">{describe(error)} <button className="button" onClick={refresh}>{t("retry")}</button></p>}
    {data?.media.length === 0 && <p className="studio-empty">{t("noMedia")}</p>}
    <section className="studio-media-grid" aria-label={t("library")} aria-busy={pending}>
      {data?.media.slice(0, limit).map((asset) => <MediaCard key={asset.id} asset={asset}
        onDelete={() => { setFailure(""); setForce(false); setDeleting(asset); }} />)}
    </section>
    <StudioPagination page={page} setPage={setPage} hasMore={(data?.media.length ?? 0) > limit} pending={pending} />
    {deleting && <StudioDialog title={t("deleteImage")} onClose={() => { if (!busy) setDeleting(undefined); }}>
      <p>{t(force ? "imageInUse" : "deleteImageHint", { name: deleting.file_name })}</p>
      {failure && <p className="studio-error" role="alert">{failure}</p>}
      <div className="studio-dialog-actions"><button className="button" disabled={busy} onClick={() => setDeleting(undefined)}>{t("cancel")}</button>
        <button className="button studio-destructive" disabled={busy} onClick={remove}>{t(busy ? "working" : force ? "forceDelete" : "delete")}</button></div>
    </StudioDialog>}
  </>;
}
