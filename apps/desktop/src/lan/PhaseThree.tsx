import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { BellRing, FileUp, FolderOpen, MousePointer2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorKey, type Snapshot } from "./api";

interface Controls {
  autoLock: boolean;
  grace: number;
  input: boolean;
  ringing: boolean;
}

interface Transfer {
  id: string;
  name: string;
  size: number;
  bytes: number;
  bytesPerSecond: number;
  sending: boolean;
  stage: "waiting" | "active" | "paused" | "complete" | "failed" | "cancelled";
  error: string | null;
}

function useControls() {
  const [state, setState] = useState<Controls>();
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    let revision = 0;
    let dispose: (() => void) | undefined;
    void (async () => {
      dispose = await listen<Controls>("lan:controls", ({ payload }) => {
        revision++;
        if (alive) setState(payload);
      });
      if (!alive) { dispose(); return; }
      const request = revision;
      const value = await invoke<Controls>("controls_state");
      if (alive && request === revision) setState(value);
    })().catch(() => {});
    return () => { alive = false; dispose?.(); };
  }, []);
  return state;
}

function useTransfers() {
  const [rows, setRows] = useState<Transfer[]>([]);
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    const stops: (() => void)[] = [];
    const register = (dispose: () => void) => { if (alive) stops.push(dispose); else dispose(); };
    const changes = new Map<string, Transfer | null>();
    void (async () => {
      register(await listen<Transfer>("lan:transfer", ({ payload }) => {
        if (!alive) return;
        changes.set(payload.id, payload);
        setRows((current) => current.some((record) => record.id === payload.id)
          ? current.map((record) => record.id === payload.id ? payload : record)
          : [...current, payload]);
      }));
      register(await listen<string>("lan:transfer-removed", ({ payload }) => {
        if (!alive) return;
        changes.set(payload, null);
        setRows((current) => current.filter((record) => record.id !== payload));
      }));
      if (!alive) return;
      const initial = await invoke<Transfer[]>("transfer_list");
      if (!alive) return;
      const merged = new Map(initial.map((item) => [item.id, item]));
      for (const [id, item] of changes) {
        if (item) merged.set(id, item);
        else merged.delete(id);
      }
      setRows([...merged.values()]);
    })().catch(() => {});
    return () => { alive = false; stops.forEach((stop) => stop()); };
  }, []);
  return rows;
}

function useAction() {
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const busy = useRef(false);
  async function run<T = void>(name: string, args?: Record<string, unknown>) {
    if (busy.current) return undefined;
    busy.current = true;
    setWorking(true);
    setError(undefined);
    try { return await invoke<T>(name, args); }
    catch (failure) { setError(errorKey(failure)); return undefined; }
    finally { setWorking(false); busy.current = false; }
  }
  return { run, error, working };
}

function size(value: number, language?: string) {
  const unit = value >= 1e9 ? "gigabyte" : value >= 1e6 ? "megabyte" : value >= 1e3 ? "kilobyte" : "byte";
  const divisor = value >= 1e9 ? 1e9 : value >= 1e6 ? 1e6 : value >= 1e3 ? 1e3 : 1;
  return new Intl.NumberFormat(language, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(value / divisor);
}

export function DesktopTransfers({ snapshot }: { snapshot: Snapshot }) {
  const { t, i18n } = useTranslation();
  const rows = useTransfers();
  const { run, error, working } = useAction();
  const supported = snapshot.deviceStatus?.features?.includes("transfer") ?? false;
  const drop = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const submit = useRef({ supported, working, run });
  useEffect(() => { submit.current = { supported, working, run }; }, [supported, working, run]);
  useEffect(() => {
    if (!isTauri()) return;
    let enabled = true;
    let dispose: (() => void) | undefined;
    void getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (!enabled) return;
      if (payload.type === "leave") { setHover(false); return; }
      const bounds = drop.current?.getBoundingClientRect();
      const x = payload.position.x / window.devicePixelRatio;
      const y = payload.position.y / window.devicePixelRatio;
      const within = !!bounds && bounds.left <= x && bounds.right >= x && bounds.top <= y && bounds.bottom >= y;
      const available = submit.current.supported && !submit.current.working && within;
      setHover(available && payload.type !== "drop");
      if (payload.type === "drop" && available) {
        const paths = payload.paths.slice(0, 12);
        void (async () => {
          for (const path of paths) await submit.current.run("transfer_send", { path });
        })();
      }
    }).then((stop) => { if (enabled) dispose = stop; else stop(); }).catch(() => {});
    return () => { enabled = false; dispose?.(); };
  }, []);

  return <section className="lan-area lan-card phase3-panel" aria-label={t("phase3.files")}>
    <h2>{t("phase3.files")}</h2>
    <div ref={drop}>
      <div className="phase3-drop" data-hover={hover && supported}>
        <FileUp size={20} strokeWidth={1.75} aria-hidden="true" />
        <div>
          <p>{t(supported ? "phase3.drop" : "phase3.offline")}</p>
          <button type="button" className="lan-button" disabled={!supported || working} onClick={() => void run("transfer_pick")}>
            {t(working ? "phase3.preparing" : "phase3.pick")}
          </button>
        </div>
      </div>
    </div>
    {error && <p role="alert">{t(error)}</p>}
    {rows.length > 0 && <ul className="phase3-files">
      {rows.map((row) => {
        const fraction = row.stage === "complete" ? 1 : row.size ? Math.min(1, row.bytes / row.size) : 0;
        const percent = Math.floor(fraction * 100);
        const stage = row.stage === "active" ? (row.sending ? "sending" : "receiving") : row.stage;
        const stateText = row.error === "INSUFFICIENT_STORAGE" ? "phase3.space"
          : row.error === "INTEGRITY" ? "phase3.integrity" : `phase3.${stage}`;
        return <li className="phase3-file" key={row.id}>
          <div className="phase3-file-heading">
            <strong>{row.name}</strong>
            <span className="lan-caption">{t(stateText)}</span>
          </div>
          <div className="phase3-progress" role="progressbar" aria-label={row.name}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ transform: `scaleX(${fraction})` }} />
          </div>
          <div className="phase3-file-heading">
            <span className="lan-caption lan-value">
              {t("phase3.amount", { current: size(row.bytes, i18n.resolvedLanguage), total: size(row.size, i18n.resolvedLanguage) })}
              {row.bytesPerSecond > 0 && t("phase3.rate", { rate: size(row.bytesPerSecond, i18n.resolvedLanguage) })}
            </span>
            {row.stage === "complete"
              ? <button className="lan-button" type="button" disabled={working} onClick={() => void run("transfer_reveal", { id: row.id })}>{t("phase3.reveal")}</button>
              : ["waiting", "active", "paused"].includes(row.stage) &&
                <button className="lan-button" type="button" disabled={working} onClick={() => void run("transfer_cancel", { id: row.id })}>{t("lan.cancel")}</button>}
          </div>
        </li>;
      })}
    </ul>}
  </section>;
}

export function DesktopRemote({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const state = useControls();
  const { run, error, working } = useAction();
  const features = snapshot.deviceStatus?.features ?? [];
  if (!snapshot.peer || !features.some((feature) => feature === "input" || feature === "ring")) return null;
  return <section className="lan-area lan-card phase3-panel" aria-label={t("phase3.devices")}>
    <h2>{t("phase3.devices")}</h2>
    <div className="exchange-actions">
      {features.includes("ring") && <button type="button" className="lan-button" disabled={!state || working}
        onClick={() => void run("toggle_phone_ring")}>
        <BellRing size={16} strokeWidth={1.75} aria-hidden="true" />
        {t(state?.ringing ? "phase3.stopRing" : "phase3.findPhone")}
      </button>}
      {features.includes("input") && <button type="button" className="lan-button" disabled={!state || working} aria-pressed={state?.input ?? false}
        onClick={() => void run("remote_input_permission", { enabled: !state?.input })}>
        <MousePointer2 size={16} strokeWidth={1.75} aria-hidden="true" />
        {t(state?.input ? "phase3.disableInput" : "phase3.enableInput")}
      </button>}
    </div>
    {features.includes("input") && <p className="lan-caption">{t("phase3.inputHint")}</p>}
    {error && <p role="alert">{t(error)}</p>}
  </section>;
}

export function DesktopTransferSettings() {
  const { t } = useTranslation();
  const state = useControls();
  const { run, error, working } = useAction();
  const [folder, setFolder] = useState<string>();
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    void invoke<string>("transfer_folder").then((path) => { if (alive) setFolder(path); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return <>
    <section className="lan-area lan-security phase3-panel" aria-label={t("phase3.general")}>
      <h2>{t("phase3.general")}</h2>
      <h3>{t("phase3.receiveFolder")}</h3>
      {folder && <p className="lan-value phase3-path">{folder}</p>}
      <div className="exchange-actions">
        <button className="lan-button" type="button" disabled={!folder || working} onClick={() => void run("transfer_open_folder")}>
          <FolderOpen size={16} strokeWidth={1.75} aria-hidden="true" />{t("phase3.openFolder")}
        </button>
        <button className="lan-button" type="button" disabled={!folder || working}
          onClick={() => void run<string>("transfer_choose_folder").then((next) => { if (next) setFolder(next); })}>
          {t("phase3.changeFolder")}
        </button>
      </div>
    </section>
    <section className="lan-area lan-security phase3-panel" aria-label={t("phase3.proximity")}>
      <h2>{t("phase3.proximity")}</h2>
      <label className="exchange-toggle">
        <input type="checkbox" checked={state?.autoLock ?? false} disabled={!state || working}
          onChange={(event) => state && void run("auto_lock_preferences", { enabled: event.currentTarget.checked, grace: state.grace })} />
        {t("phase3.lockWhenAway")}
      </label>
      <label className="lan-policy">
        {t("phase3.grace")}
        <select value={state?.grace ?? 60} disabled={!state?.autoLock || working}
          onChange={(event) => void run("auto_lock_preferences", { enabled: true, grace: Number(event.currentTarget.value) })}>
          {[30, 60, 180, 300].map((value) => <option key={value} value={value}>{t(`phase3.grace${value}`)}</option>)}
        </select>
      </label>
      {error && <p role="alert">{t(error)}</p>}
    </section>
  </>;
}
