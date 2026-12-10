import { invoke } from "@tauri-apps/api/core";
import { Check, ChevronDown, Copy, Link2, RefreshCw, ShieldCheck, Unplug, WifiOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey, type Grant, type Peer, type Policy, type Snapshot } from "./api";

function Dialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby={heading} className="lan-dialog"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}>
      <h2 id={heading}>{title}</h2>
      {children}
    </dialog>
  );
}

export function PairingPrompt({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string>();
  const pairing = snapshot.pairing;
  if (!pairing) return null;
  async function confirm(accept: boolean) {
    if (!pairing || waiting) return;
    setWaiting(true);
    setError(undefined);
    try {
      await invoke("confirm_pairing", { sessionId: pairing.sessionId, accept });
    } catch (error) {
      setError(errorKey(error));
      setWaiting(false);
    }
  }
  return (
    <Dialog title={t("lan.matchTitle")} onCancel={() => void confirm(false)}>
      <p>{t("lan.matchHint", { name: pairing.deviceName })}</p>
      <output className="lan-sas">{pairing.sas}</output>
      {waiting && <p role="status">{t("lan.waiting")}</p>}
      {error && <p role="alert">{t(error)}</p>}
      <div className="lan-actions">
        <button className="lan-button" disabled={waiting} onClick={() => void confirm(false)}>{t("lan.decline")}</button>
        <button className="lan-button primary" disabled={waiting} onClick={() => void confirm(true)}>{t("lan.confirm")}</button>
      </div>
    </Dialog>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setError(false);
      setCopied(true);
    } catch {
      setError(true);
    }
  }
  return (
    <span className="lan-copy" data-copied={copied}>
      <button type="button" className="lan-icon-button" title={label} aria-label={label} onClick={() => void copy()}>
        <Copy className="lan-copy-idle" size={16} strokeWidth={1.75} aria-hidden="true" />
        <Check className="lan-copy-done" size={16} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <span className="sr-only" role="status">{copied ? t("lan.copied") : error ? t("lan.copyError") : ""}</span>
    </span>
  );
}

function Code({ grant }: { grant: Grant }) {
  const { t, i18n } = useTranslation();
  const [remaining, setRemaining] = useState(() => Math.max(0, grant.expiresAt - Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const time = Math.max(0, grant.expiresAt - Date.now());
      setRemaining(time);
      if (time === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [grant.expiresAt]);
  if (!remaining) {
    return <div className="lan-empty" role="status">{t("lan.expired")}</div>;
  }
  const seconds = Math.ceil(remaining / 1000);
  const clock = new Intl.NumberFormat(i18n.resolvedLanguage, { style: "unit", unit: "second", unitDisplay: "short" }).format(seconds);
  return (
    <div className="lan-code-layout">
      <div className="lan-code">
        <div className="lan-qr">
          <QRCodeSVG value={JSON.stringify(grant.qr)} title={t("lan.qrLabel")} width={192} height={192} marginSize={4} />
        </div>
        <div className="lan-expiry">
          <div className="lan-expiry-label">{t("lan.expires")} <span className="lan-value">{clock}</span></div>
          <div className="lan-countdown" role="progressbar" aria-label={t("lan.expires")} aria-valuemin={0} aria-valuemax={60} aria-valuenow={seconds}>
            <div style={{ transform: `scaleX(${remaining / 60_000})` }} />
          </div>
        </div>
      </div>
      <details className="lan-manual">
        <summary>{t("lan.manual")} <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" /></summary>
        <p>{t("lan.manualHint")}</p>
        <dl>
          {grant.ips.map((ip) => (
            <div className="lan-detail" key={ip}>
              <dt>{t("lan.address")}</dt>
              <dd className="lan-value">{ip}<CopyButton label={t("lan.copyAddress", { ip })} value={ip} /></dd>
            </div>
          ))}
          <div className="lan-detail">
            <dt>{t("lan.port")}</dt>
            <dd className="lan-value">{grant.port}<CopyButton label={t("lan.copyPort")} value={String(grant.port)} /></dd>
          </div>
          <div className="lan-detail">
            <dt>{t("lan.pin")}</dt>
            <dd className="lan-value">{grant.manualPin.slice(0, 3)}-{grant.manualPin.slice(3)}<CopyButton label={t("lan.copyPin")} value={grant.manualPin} /></dd>
          </div>
        </dl>
      </details>
    </div>
  );
}

export function PairingScreen({ snapshot, grant, onGrant }: { snapshot: Snapshot; grant?: Grant; onGrant: (value: Grant) => void }) {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const issue = snapshot.pairingResult;
  const disabled = snapshot.phase !== "ready" || !snapshot.hasLan || !!snapshot.pairing;
  const explanation = snapshot.phase === "starting" ? "lan.starting" : snapshot.phase === "unavailable" ? "lan.unavailable"
    : snapshot.phase === "connected" ? "lan.alreadyConnected" : !snapshot.hasLan ? "lan.noLan" : "lan.scanHint";
  async function generate() {
    setPending(true);
    setError(undefined);
    try {
      onGrant(await invoke<Grant>("get_pairing_payload"));
    } catch (error) {
      setError(errorKey(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="lan-area" aria-label={t("lan.qrLabel")}>
      <div className="lan-toolbar">
        <p role="status">{t(explanation)}</p>
        <button type="button" className={grant ? "lan-button" : "lan-button primary"} disabled={disabled || pending} onClick={() => void generate()}>
          <RefreshCw className="lan-refresh" size={16} strokeWidth={1.75} aria-hidden="true" />
          {t(grant ? "lan.regenerate" : "lan.generate")}
        </button>
      </div>
      {(error || issue) && <p className="lan-message" role="status">
        {t(error ?? (issue === "declined" ? "lan.declined" : issue === "expired" ? "lan.expired" : "lan.sessionEnded"))}
      </p>}
      {grant && !disabled ? <Code key={grant.qr.token} grant={grant} /> : null}
    </section>
  );
}

export function ConnectionIndicator({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const name = snapshot.peer?.device_name;
  return (
    <div aria-live="polite" className="lan-indicator" data-connected={!!name}>
      {name ? <ShieldCheck size={17} strokeWidth={1.75} aria-hidden="true" /> : <WifiOff size={17} strokeWidth={1.75} aria-hidden="true" />}
      <span>{name ? t("lan.connectedTo", { name }) : t("lan.notConnected")}</span>
    </div>
  );
}

export function Dashboard({ snapshot }: { snapshot: Snapshot }) {
  const { t, i18n } = useTranslation();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const status = snapshot.deviceStatus;
  const name = snapshot.peer?.device_name;
  const locale = i18n.resolvedLanguage;
  const unit = (value: number, unit: "millisecond" | "gigabyte") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(value);
  async function action(command: string) {
    setPending(true);
    setError(undefined);
    try {
      await invoke(command);
    } catch (error) {
      setError(errorKey(error));
    } finally {
      setPending(false);
    }
  }
  if (!name) {
    return <div className="lan-area lan-empty">
      <Link2 size={20} strokeWidth={1.75} aria-hidden="true" /> <p>{t("lan.dashboardEmpty")}</p>
    </div>;
  }
  return (
    <section className="lan-area lan-card" aria-label={t("lan.connection")}>
      <h2>{name}</h2>
      <div className="lan-secure"><ShieldCheck size={16} strokeWidth={1.75} aria-hidden="true" /> {t("lan.encrypted")}</div>
      <dl className="lan-metrics">
        <div>
          <dt>{t("lan.battery")}</dt>
          <dd className="lan-value" data-warning={!!status && status.batteryLevel < 15}>
            {status ? new Intl.NumberFormat(locale, { style: "percent" }).format(status.batteryLevel / 100) : t("lan.pending")}
          </dd>
          {status?.isCharging && <span className="lan-caption">{t("lan.charging")}</span>}
        </div>
        <div><dt>{t("lan.space")}</dt><dd className="lan-value">{status ? unit(status.freeStorageBytes / 1e9, "gigabyte") : t("lan.pending")}</dd></div>
        <div><dt>{t("lan.latency")}</dt><dd className="lan-value">{snapshot.latencyMs === null ? t("lan.pending") : unit(snapshot.latencyMs, "millisecond")}</dd></div>
      </dl>
      <div className="lan-actions">
        <button className="lan-button" disabled={pending} onClick={() => void action("send_encrypted_ping")}>{t("lan.testPing")}</button>
        <button className="lan-button" disabled={pending} onClick={() => void action("disconnect_current")}>
          <Unplug size={16} strokeWidth={1.75} aria-hidden="true" /> {t("lan.disconnect")}
        </button>
      </div>
      {error && <p role="alert">{t(error)}</p>}
    </section>
  );
}

export function SecuritySettings({ snapshot }: { snapshot: Snapshot }) {
  const { t, i18n } = useTranslation();
  const [peers, setPeers] = useState<Peer[]>([]);
  const [policy, setPolicy] = useState<Policy>();
  const [selected, setSelected] = useState<Peer>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const phase = snapshot.phase;
  const activePeer = snapshot.peer?.device_id;
  useEffect(() => {
    if (phase !== "ready" && phase !== "connected") return;
    let disposed = false;
    void Promise.all([invoke<Peer[]>("list_trusted_devices"), invoke<Policy>("get_session_policy")])
      .then(([peers, policy]) => {
        if (!disposed) { setPeers(peers); setPolicy(policy); }
      })
      .catch((error) => { if (!disposed) setError(errorKey(error)); });
    return () => { disposed = true; };
  }, [phase, activePeer]);

  async function savePolicy(policy: Policy) {
    setPending(true);
    setError(undefined);
    try { await invoke("set_session_policy", { policy }); setPolicy(policy); }
    catch (error) { setError(errorKey(error)); }
    finally { setPending(false); }
  }
  async function revoke() {
    if (!selected) return;
    setPending(true);
    setError(undefined);
    try {
      await invoke("revoke_device", { deviceId: selected.device_id });
      setPeers((peers) => peers.filter((peer) => peer.device_id !== selected.device_id));
      setSelected(undefined);
    } catch (error) {
      setError(errorKey(error));
    } finally {
      setPending(false);
    }
  }
  const date = (time: number) => new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium", timeStyle: "short" }).format(time);
  return (
    <section className="lan-area lan-security" aria-label={t("lan.security")}>
      <h2>{t("lan.security")}</h2>
      <label className="lan-policy">{t("lan.policy")}
        <select value={policy ?? ""} disabled={pending || !policy} onChange={(event) => void savePolicy(event.currentTarget.value as Policy)}>
          <option value="" disabled>{t("lan.pending")}</option>
          <option value="7d">{t("lan.week")}</option>
          <option value="30d">{t("lan.month")}</option>
          <option value="always_ask_on_reboot">{t("lan.restart")}</option>
        </select>
      </label>
      <h3>{t("lan.trusted")}</h3>
      {peers.length === 0 ? <p className="lan-caption">{t("lan.noPeers")}</p> :
        <ul className="lan-peer-list">
          {peers.map((peer) => <li key={peer.device_id}>
            <div><strong>{peer.device_name}</strong><p>{t("lan.pairedAt", { date: date(peer.paired_at) })}</p>
            <p>{t("lan.lastSeen", { date: date(peer.last_seen_at) })}</p></div>
            <button className="lan-button" disabled={pending} onClick={() => setSelected(peer)}>{t("lan.revoke")}</button>
          </li>)}
        </ul>}
      {error && <p role="alert">{t(error)}</p>}
      {selected && <Dialog title={t("lan.revoke")} onCancel={() => { if (!pending) setSelected(undefined); }}>
        <p>{t("lan.revokeHint", { name: selected.device_name })}</p>
        {error && <p role="alert">{t(error)}</p>}
        <div className="lan-actions">
          <button className="lan-button" disabled={pending} onClick={() => setSelected(undefined)}>{t("lan.cancel")}</button>
          <button className="lan-button danger" disabled={pending} onClick={() => void revoke()}>{t("lan.revoke")}</button>
        </div>
      </Dialog>}
    </section>
  );
}
