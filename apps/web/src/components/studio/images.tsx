"use client";

import { useRef, useState, type DragEvent } from "react";
import Image from "next/image";
import { FolderOpen, ImagePlus, Upload, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { MediaAsset } from "@/lib/media-repo";
import { studioRequest, StudioRequestError, useStudioData, useStudioError } from "./client";
import { StudioDialog } from "./dialog";
import { StudioPagination } from "./pagination";

const allowed = ["image/png", "image/jpeg", "image/webp", "image/avif"];
const accept = allowed.join(",");
const limit = 18;
type Prepared = { file: File; originalBytes: number; width: number; height: number; alt: string };

async function prepareImage(file: File): Promise<Prepared> {
  if (!allowed.includes(file.type)) throw new StudioRequestError("UNSUPPORTED_IMAGE");
  if (file.size > 32 * 1024 * 1024) throw new StudioRequestError("IMAGE_TOO_LARGE");
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new StudioRequestError("INVALID_IMAGE"); }
  try {
    const scale = Math.min(1, 1600 / bitmap.width, 4096 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new StudioRequestError("INVALID_IMAGE");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", .85));
    if (!blob || blob.type !== "image/webp") throw new StudioRequestError("INVALID_IMAGE");
    if (blob.size > 5 * 1024 * 1024) throw new StudioRequestError("IMAGE_TOO_LARGE");
    const name = file.name.replace(/\.[^.]+$/, "").trim() || "image";
    return { file: new File([blob], name + ".webp", { type: blob.type }), originalBytes: file.size,
      width: canvas.width, height: canvas.height, alt: "" };
  } finally { bitmap.close(); }
}

export function StudioThumbnail({ asset }: { asset: Pick<MediaAsset, "public_url" | "alt_text"> }) {
  return <div className="studio-thumbnail"><Image src={asset.public_url} alt={asset.alt_text} fill unoptimized sizes="(max-width: 660px) 100vw, 320px" /></div>;
}

export function ImageUpload({ multiple, initialFiles, onUploaded, caption = false }: {
  multiple?: boolean; initialFiles?: File[]; onUploaded: (asset: MediaAsset, caption: string) => void; caption?: boolean;
}) {
  const t = useTranslations("Studio");
  const locale = useLocale();
  const describe = useStudioError();
  const [items, setItems] = useState<Prepared[]>([]);
  const [queued, setQueued] = useState(initialFiles ?? []);
  const [legend, setLegend] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  async function stage(files: File[]) {
    if (busy || !files.length) return;
    setBusy(true);
    setQueued([]);
    setFailure("");
    setMessage("");
    const prepared: Prepared[] = [];
    try {
      for (const file of (multiple ? files : files.slice(0, 1))) {
        try { prepared.push(await prepareImage(file)); }
        catch (reason) { setFailure(describe(reason)); }
      }
      setItems((current) => multiple ? [...current, ...prepared] : prepared.length ? prepared : current);
    } finally { setBusy(false); }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    void stage(Array.from(event.dataTransfer.files));
  }

  async function upload() {
    if (busy || items.some((item) => !item.alt.trim())) return;
    setBusy(true);
    setFailure("");
    const remaining = [...items];
    try {
      for (const image of items) {
        const body = new FormData();
        body.set("file", image.file);
        body.set("alt_text", image.alt.trim());
        body.set("width", String(image.width));
        body.set("height", String(image.height));
        const result = await studioRequest<{ media: MediaAsset }>("/media", { method: "POST", body });
        remaining.shift();
        onUploaded(result.media, legend.trim());
      }
      setMessage(t("uploaded", { count: items.length }));
    } catch (reason) { setFailure(describe(reason)); }
    finally { setItems(remaining); setBusy(false); }
  }

  return <div className="studio-upload">
    <input type="file" ref={input} accept={accept} multiple={multiple} hidden onChange={(event) => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      void stage(files);
    }} />
    <button className="studio-drop-zone" type="button" disabled={busy} onDragOver={(event) => event.preventDefault()}
      onDrop={drop} onClick={() => input.current?.click()}>
      <Upload size={21} strokeWidth={1.75} aria-hidden />
      <strong>{t("dropImages")}</strong><span>{t("imageConstraints")}</span>
    </button>
    {queued.length > 0 && <button className="button" type="button" onClick={() => void stage(queued)} disabled={busy}>
      <ImagePlus size={17} strokeWidth={1.75} aria-hidden />{t("preparePasted")}
    </button>}
    {items.map((image, index) => <div className="studio-upload-file" key={index}>
      <div><strong>{image.file.name}</strong><small>{t("conversion", {
        before: numbers.format(image.originalBytes / 1024), after: numbers.format(image.file.size / 1024), width: image.width, height: image.height,
      })}</small></div>
      <label className="studio-field"><span>{t("altText")}</span>
        <input required value={image.alt} disabled={busy} maxLength={250} onChange={(event) => {
          setItems(items.map((item, i) => i === index ? { ...item, alt: event.target.value } : item));
        }} /></label>
      <button className="button icon-button" type="button" disabled={busy} aria-label={t("remove")} onClick={() => setItems(items.filter((_, i) => i !== index))}>
        <X size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </div>)}
    {caption && items.length > 0 && <label className="studio-field"><span>{t("caption")}</span>
      <input value={legend} maxLength={250} disabled={busy} onChange={(event) => setLegend(event.target.value)} />
    </label>}
    {failure && <p className="studio-error" role="alert">{failure}</p>}
    {message && <p className="studio-success" role="status">{message}</p>}
    {(items.length > 0 || busy) && <button className="button primary" type="button" onClick={upload}
      disabled={busy || items.some((item) => !item.alt.trim())}>{t(busy ? "working" : "upload")}</button>}
  </div>;
}

export function MediaPicker({ initialFiles, caption = false, onClose, onChoose }: {
  initialFiles?: File[]; caption?: boolean; onClose: () => void;
  onChoose: (asset: MediaAsset, caption: string) => void;
}) {
  const t = useTranslations("Studio");
  const describe = useStudioError();
  const [tab, setTab] = useState<"upload" | "library">(initialFiles?.length ? "upload" : "library");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<MediaAsset>();
  const [alt, setAlt] = useState("");
  const [legend, setLegend] = useState("");
  const { data, error, pending, refresh } = useStudioData<{ media: MediaAsset[] }>("/media?limit=" + (limit + 1) + "&offset=" + page * limit);
  return <StudioDialog title={t("selectImage")} onClose={onClose} wide>
    <div className="studio-picker-tabs" role="group" aria-label={t("selectImage")}>
      <button type="button" className="button" aria-pressed={tab === "upload"} onClick={() => setTab("upload")}>
        <Upload size={16} strokeWidth={1.75} aria-hidden />{t("uploadTab")}
      </button>
      <button type="button" className="button" aria-pressed={tab === "library"} onClick={() => setTab("library")}>
        <FolderOpen size={16} strokeWidth={1.75} aria-hidden />{t("library")}
      </button>
    </div>
    {tab === "upload" ? <ImageUpload initialFiles={initialFiles} onUploaded={onChoose} caption={caption} /> : <>
      {error ? <p className="studio-error" role="alert">{describe(error)} <button className="button" onClick={refresh}>{t("retry")}</button></p> :
        !data ? <p role="status">{t("loading")}</p> : data.media.length === 0 ? <p>{t("noMedia")}</p> :
          <div className="studio-picker-grid">{data.media.slice(0, limit).map((asset) =>
            <button type="button" key={asset.id} aria-pressed={selected?.id === asset.id}
              onClick={() => { setSelected(asset); setAlt(asset.alt_text); }}>
              <StudioThumbnail asset={asset} /><span>{asset.file_name}</span>
            </button>
          )}</div>}
      <StudioPagination page={page} setPage={setPage} hasMore={(data?.media.length ?? 0) > limit} pending={pending} />
      {selected && <div className="studio-picker-fields">
        <label className="studio-field"><span>{t("altText")}</span><input required maxLength={250} value={alt} onChange={(e) => setAlt(e.target.value)} /></label>
        {caption && <label className="studio-field"><span>{t("caption")}</span><input maxLength={250} value={legend} onChange={(e) => setLegend(e.target.value)} /></label>}
        <button type="button" className="button primary" disabled={!alt.trim()} onClick={() => onChoose({ ...selected, alt_text: alt.trim() }, legend.trim())}>
          {t("useImage")}
        </button>
      </div>}
    </>}
  </StudioDialog>;
}
