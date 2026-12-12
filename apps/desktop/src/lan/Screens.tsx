import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import {
  Activity,
  Battery,
  BatteryCharging,
  BellRing,
  Check,
  Copy,
  HardDrive,
  KeyRound,
  Link2,
  QrCode,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, ConfirmModal, Modal, Select, useToast } from "../components/ui";
import { errorKey, useTrustedPeers, type Grant, type Peer, type Policy, type Snapshot } from "./api";
import type { ControlsState } from "./PhaseThree";

gsap.registerPlugin(useGSAP);

export function PairingPrompt({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string>();
  const pairing = snapshot.pairing;
  if (!pairing) return null;

  const sasParts = pairing.sas.split("-");

  async function confirm(accept: boolean) {
    if (!pairing || waiting) return;
    setWaiting(true);
    setError(undefined);
    try {
      await invoke("confirm_pairing", { sessionId: pairing.sessionId, accept });
    } catch (err) {
      setError(errorKey(err));
      setWaiting(false);
    }
  }

  return (
    <Modal
      open
      title={t("lan.matchTitle")}
      description={t("lan.matchHint", { name: pairing.deviceName })}
      dismissible={!waiting}
      onClose={() => void confirm(false)}
      icon={
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
        >
          <ShieldCheck size={18} strokeWidth={1.75} />
        </span>
      }
    >
      <output className="my-3 flex items-center justify-center gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-5">
        {sasParts.map((part, idx) => (
          <span key={`${part}-${idx}`} className="flex items-center gap-3">
            {idx > 0 && <span className="font-tabular text-2xl font-bold text-[var(--text-muted)]">-</span>}
            <span className="font-tabular text-4xl font-bold tracking-[0.14em] text-[var(--text-primary)]">
              {part}
            </span>
          </span>
        ))}
      </output>

      {waiting && (
        <p role="status" className="mb-3 text-center text-[0.8125rem] font-medium text-[var(--accent-text)]">
          {t("lan.waiting")}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-subtle)] px-3 py-2 text-[0.8125rem] font-medium text-[var(--status-error)]"
        >
          {t(error)}
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        <Button variant="secondary" disabled={waiting} onClick={() => void confirm(false)}>
          {t("lan.decline")}
        </Button>
        <Button variant="primary" disabled={waiting} onClick={() => void confirm(true)}>
          <ShieldCheck size={15} strokeWidth={1.75} aria-hidden="true" />
          {t("lan.confirm")}
        </Button>
      </div>
    </Modal>
  );
}

function CopyField({
  label,
  displayValue,
  copyValue,
  copyAriaLabel,
  toastMessage,
}: {
  label: string;
  displayValue: string;
  copyValue: string;
  copyAriaLabel: string;
  toastMessage: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
      toast.success(toastMessage);
    } catch {
      toast.error(t("lan.copyError"));
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
      <div className="min-w-0">
        <span className="block text-[0.71875rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </span>
        <span className="font-tabular mt-0.5 block truncate text-[0.96875rem] font-semibold text-[var(--text-primary)]">
          {displayValue}
        </span>
      </div>
      <Button
        variant="secondary"
        size="icon"
        data-copied={copied}
        title={copyAriaLabel}
        aria-label={copyAriaLabel}
        onClick={() => void handleCopy()}
      >
        <span className="vault-copy-glyphs">
          <Copy className="vault-copy-idle" size={15} strokeWidth={1.75} aria-hidden="true" />
          <Check className="vault-copy-done" size={15} strokeWidth={1.85} aria-hidden="true" />
        </span>
      </Button>
    </div>
  );
}

export function TrustedDevicesCard({
  snapshot,
  peers,
  onRevoke,
  className = "",
}: {
  snapshot: Snapshot;
  peers: Peer[];
  onRevoke: (deviceId: string) => Promise<void>;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [selected, setSelected] = useState<Peer>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const formatDate = (time: number) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium", timeStyle: "short" }).format(time);

  async function confirmRevoke() {
    if (!selected) return;
    setPending(true);
    setError(undefined);
    const target = selected;
    try {
      await onRevoke(target.device_id);
      setSelected(undefined);
      toast.success(t("ui.revokedNotice", { name: target.device_name }));
    } catch (err) {
      const msg = t(errorKey(err));
      setError(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Card
        title={t("lan.trusted")}
        description={t("ui.trustedDevicesSubtitle")}
        icon={<Smartphone size={17} strokeWidth={1.75} />}
        className={className}
      >
        {peers.length === 0 ? (
          <p className="m-0 text-[0.84375rem] text-[var(--text-secondary)]">{t("lan.noPeers")}</p>
        ) : (
          <ul className="grid list-none gap-2.5 p-0">
            {peers.map((peer) => {
              const isCurrent = snapshot.peer?.device_id === peer.device_id;
              return (
                <li
                  key={peer.device_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                        isCurrent
                          ? "border-[var(--status-connected-border)] bg-[var(--status-connected-subtle)] text-[var(--status-connected)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <Smartphone size={16} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="truncate text-[0.875rem] font-semibold text-[var(--text-primary)]">
                          {peer.device_name}
                        </strong>
                        {isCurrent && (
                          <Badge variant="connected" dot>
                            {t("ui.activeNow")}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 mb-0 text-[0.75rem] text-[var(--text-secondary)]">
                        {t("lan.pairedAt", { date: formatDate(peer.paired_at) })} ·{" "}
                        {t("lan.lastSeen", { date: formatDate(peer.last_seen_at) })}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="danger-subtle"
                    size="sm"
                    disabled={pending}
                    onClick={() => {
                      setError(undefined);
                      setSelected(peer);
                    }}
                  >
                    <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                    {t("lan.revoke")}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <ConfirmModal
        open={!!selected}
        title={t("lan.revoke")}
        description={selected ? t("lan.revokeHint", { name: selected.device_name }) : ""}
        confirmLabel={t("lan.revoke")}
        variant="danger"
        pending={pending}
        error={error}
        onCancel={() => {
          if (!pending) setSelected(undefined);
        }}
        onConfirm={() => void confirmRevoke()}
      />
    </>
  );
}

export function PairingScreen({
  snapshot,
  grant,
  onGrant,
}: {
  snapshot: Snapshot;
  grant?: Grant;
  onGrant: (value: Grant | undefined) => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { peers, removePeer } = useTrustedPeers(snapshot);
  const [pending, setPending] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const [remaining, setRemaining] = useState(() => (grant ? Math.max(0, grant.expiresAt - Date.now()) : 0));
  const autoRequested = useRef(false);
  const pulseScope = useRef<HTMLDivElement>(null);

  const isConnected = snapshot.phase === "connected" && !!snapshot.peer;
  const canGenerate = snapshot.phase === "ready" && snapshot.hasLan && !snapshot.pairing;

  useEffect(() => {
    if (!grant) {
      setRemaining(0);
      return;
    }
    const update = () => Math.max(0, grant.expiresAt - Date.now());
    setRemaining(update());
    const timer = window.setInterval(() => {
      const time = update();
      setRemaining(time);
      if (time === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [grant]);

  async function generate() {
    if (!canGenerate || pending) return;
    setPending(true);
    try {
      const next = await invoke<Grant>("get_pairing_payload");
      onGrant(next);
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    if (isConnected) {
      autoRequested.current = false;
      return;
    }
    if (canGenerate && !grant && !pending && !autoRequested.current) {
      autoRequested.current = true;
      void generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canGenerate, isConnected, grant]);

  useGSAP(
    () => {
      if (isConnected || !grant || remaining === 0) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          ".pairing-pulse-ring",
          { scale: 0.9, opacity: 0.75 },
          { scale: 1.7, opacity: 0, duration: 1.8, ease: "power2.out", repeat: -1 },
        );
      });
      return () => mm.revert();
    },
    { scope: pulseScope, dependencies: [isConnected, grant?.qr.token, remaining > 0] },
  );

  async function runSessionAction(command: "send_encrypted_ping" | "disconnect_current", regenerateAfter = false) {
    setSessionBusy(true);
    try {
      await invoke(command);
      if (command === "send_encrypted_ping") {
        toast.success(t("ui.pingSuccess"));
      } else {
        toast.info(t("ui.disconnectedNotice"));
        if (regenerateAfter) {
          autoRequested.current = false;
          onGrant(undefined);
        }
      }
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setSessionBusy(false);
    }
  }

  const locale = i18n.resolvedLanguage;
  const formatUnit = (value: number, unit: "millisecond" | "gigabyte") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(
      value,
    );

  if (isConnected && snapshot.peer) {
    const status = snapshot.deviceStatus;
    return (
      <div className="grid gap-4">
        <div className="grid gap-4 lg:grid-cols-12">
          <Card
            elevated
            title={t("ui.activeSessionTitle")}
            description={t("ui.activeSessionSubtitle")}
            icon={<ShieldCheck size={17} strokeWidth={1.75} />}
            action={
              <Badge variant="connected" dot>
                {t("sidebar.tlsActive")}
              </Badge>
            }
            className="lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--status-connected-border)] bg-[var(--status-connected-subtle)] text-[var(--status-connected)]"
                >
                  <Smartphone size={20} strokeWidth={1.75} />
                </span>
                <div>
                  <h3 className="m-0 font-[var(--font-display)] text-[1.0625rem] font-bold text-[var(--text-primary)]">
                    {snapshot.peer.device_name}
                  </h3>
                  <p className="mt-0.5 mb-0 flex items-center gap-2 font-tabular text-[0.78125rem] text-[var(--text-secondary)]">
                    <span>{t("ui.localIpLabel")}:</span>
                    <span className="text-[var(--text-primary)]">{snapshot.peerIp ?? t("ui.localNetwork")}</span>
                  </p>
                </div>
              </div>
              {snapshot.latencyMs !== null && (
                <Badge variant="neutral">
                  <Activity size={12} strokeWidth={1.75} aria-hidden="true" />
                  <span className="font-tabular">{formatUnit(snapshot.latencyMs, "millisecond")}</span>
                </Badge>
              )}
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <span className="text-[0.75rem] font-medium text-[var(--text-secondary)]">{t("lan.battery")}</span>
                <p
                  className={`font-tabular mt-1 mb-0 text-[1.0625rem] font-semibold ${
                    status && status.batteryLevel < 15 ? "text-[var(--status-warning)]" : "text-[var(--text-primary)]"
                  }`}
                >
                  {status
                    ? new Intl.NumberFormat(locale, { style: "percent" }).format(status.batteryLevel / 100)
                    : t("lan.pending")}
                  {status?.isCharging && (
                    <span className="ml-1.5 text-[0.75rem] font-normal text-[var(--text-secondary)]">
                      · {t("lan.charging")}
                    </span>
                  )}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <span className="text-[0.75rem] font-medium text-[var(--text-secondary)]">{t("lan.space")}</span>
                <p className="font-tabular mt-1 mb-0 text-[1.0625rem] font-semibold text-[var(--text-primary)]">
                  {status ? formatUnit(status.freeStorageBytes / 1e9, "gigabyte") : t("lan.pending")}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                disabled={sessionBusy}
                onClick={() => void runSessionAction("send_encrypted_ping")}
              >
                <Activity size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("lan.testPing")}
              </Button>
              <Button
                variant="danger-subtle"
                disabled={sessionBusy}
                onClick={() => void runSessionAction("disconnect_current")}
              >
                <Unplug size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("ui.disconnectNow")}
              </Button>
            </div>
          </Card>

          <Card
            title={t("ui.pairAnotherTitle")}
            icon={<QrCode size={17} strokeWidth={1.75} />}
            className="lg:col-span-5"
          >
            <p className="mt-0 mb-3 text-[0.8125rem] leading-relaxed text-[var(--text-secondary)]">
              {t("ui.pairAnotherHint")}
            </p>
            <ol className="m-0 mb-4 grid list-none gap-2 p-0 text-[0.8125rem] text-[var(--text-secondary)]">
              {[t("ui.pairAnotherStep1"), t("ui.pairAnotherStep2"), t("ui.pairAnotherStep3")].map((step, i) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="font-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[0.71875rem] font-bold text-[var(--accent-text)]">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <Button
              variant="primary"
              className="w-full"
              disabled={sessionBusy}
              onClick={() => void runSessionAction("disconnect_current", true)}
            >
              <RefreshCw size={15} strokeWidth={1.75} aria-hidden="true" />
              {t("ui.disconnectAndPair")}
            </Button>
          </Card>
        </div>

        <TrustedDevicesCard snapshot={snapshot} peers={peers} onRevoke={removePeer} />
      </div>
    );
  }

  // DISCONNECTED STATE: 2-Column Layout Always Visible (QR Code Left + Manual Pairing Always Open Right)
  const seconds = Math.ceil(remaining / 1000);
  const clock = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "short",
  }).format(seconds);
  const activeGrant = grant && remaining > 0 ? grant : undefined;
  const issue = snapshot.pairingResult;

  return (
    <div ref={pulseScope} className="grid gap-4">
      {(!snapshot.hasLan || snapshot.phase !== "ready" || issue) && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)] px-3.5 py-2.5 text-[0.8125rem] font-medium text-[var(--text-primary)]"
        >
          <span>
            {t(
              snapshot.phase === "starting"
                ? "lan.starting"
                : snapshot.phase === "unavailable"
                  ? "lan.unavailable"
                  : !snapshot.hasLan
                    ? "lan.noLan"
                    : issue === "declined"
                      ? "lan.declined"
                      : issue === "expired"
                        ? "lan.expired"
                        : "lan.sessionEnded",
            )}
          </span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column: Quick Pairing (QR Code) */}
        <Card
          elevated
          title={t("ui.qrCardTitle")}
          description={t("ui.qrCardSubtitle")}
          icon={<QrCode size={17} strokeWidth={1.75} />}
          action={
            <Button
              variant={activeGrant ? "secondary" : "primary"}
              size="sm"
              disabled={!canGenerate || pending}
              onClick={() => void generate()}
            >
              <RefreshCw
                size={14}
                strokeWidth={1.75}
                aria-hidden="true"
                className={pending ? "animate-spin" : undefined}
              />
              {t(grant ? "lan.regenerate" : "lan.generate")}
            </Button>
          }
          className="lg:col-span-6"
        >
          <div className="flex flex-col items-center">
            <div className="relative flex h-[220px] w-[220px] items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-white p-3 shadow-sm">
              {activeGrant ? (
                <QRCodeSVG
                  value={JSON.stringify(activeGrant.qr)}
                  title={t("lan.qrLabel")}
                  width={192}
                  height={192}
                  marginSize={2}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 px-4 text-center text-[#111317]">
                  <QrCode size={36} strokeWidth={1.5} className="text-[#6B7280]" aria-hidden="true" />
                  <p className="m-0 text-[0.8125rem] font-medium text-[#4B5563]">
                    {t(grant ? "lan.expired" : !snapshot.hasLan ? "lan.noLan" : "lan.scanHint")}
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!canGenerate || pending}
                    onClick={() => void generate()}
                  >
                    <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t(grant ? "lan.regenerate" : "lan.generate")}
                  </Button>
                </div>
              )}
            </div>

            {activeGrant && (
              <div className="mt-4 w-full max-w-[18rem]">
                <div className="mb-1.5 flex items-center justify-between text-[0.78125rem]">
                  <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                    <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                      <span className="pairing-pulse-ring absolute inset-0 rounded-full bg-[var(--accent-primary)]" />
                      <span className="relative h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                    </span>
                    {t("lan.expires")}
                  </span>
                  <span className="font-tabular font-semibold text-[var(--text-primary)]">{clock}</span>
                </div>
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]"
                  role="progressbar"
                  aria-label={t("lan.expires")}
                  aria-valuemin={0}
                  aria-valuemax={60}
                  aria-valuenow={seconds}
                >
                  <div
                    className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-200 linear"
                    style={{ transform: `scaleX(${remaining / 60_000})` }}
                  />
                </div>
                <p className="mt-2 mb-0 text-center text-[0.75rem] text-[var(--text-muted)]">
                  {t("ui.qrWaitingPulse")}
                </p>
              </div>
            )}
          </div>

          <ol className="mt-5 mb-0 grid list-none gap-2 border-t border-[var(--border-hairline)] pt-4 p-0 text-[0.8125rem] text-[var(--text-secondary)]">
            {[t("ui.qrStep1"), t("ui.qrStep2"), t("ui.qrStep3")].map((step, index) => (
              <li key={step} className="flex items-start gap-2.5">
                <span className="font-tabular mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[0.71875rem] font-bold text-[var(--accent-text)]">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </Card>

        {/* Right Column: Manual Pairing (ALWAYS OPEN — Never Hidden!) */}
        <Card
          title={t("ui.manualCardTitle")}
          description={t("ui.manualCardSubtitle")}
          icon={<KeyRound size={17} strokeWidth={1.75} />}
          className="lg:col-span-6"
        >
          <p className="mt-0 mb-3.5 text-[0.8125rem] leading-relaxed text-[var(--text-secondary)]">
            {t("ui.manualWhenToUse")}
          </p>

          {activeGrant ? (
            <div className="grid gap-2.5">
              {activeGrant.ips.map((ip) => (
                <CopyField
                  key={ip}
                  label={t("lan.address")}
                  displayValue={ip}
                  copyValue={ip}
                  copyAriaLabel={t("lan.copyAddress", { ip })}
                  toastMessage={t("ui.copiedIp")}
                />
              ))}
              <CopyField
                label={t("lan.port")}
                displayValue={String(activeGrant.port)}
                copyValue={String(activeGrant.port)}
                copyAriaLabel={t("lan.copyPort")}
                toastMessage={t("ui.copiedPort")}
              />
              <CopyField
                label={t("lan.pin")}
                displayValue={`${activeGrant.manualPin.slice(0, 3)}-${activeGrant.manualPin.slice(3)}`}
                copyValue={activeGrant.manualPin}
                copyAriaLabel={t("lan.copyPin")}
                toastMessage={t("ui.copiedPin")}
              />
            </div>
          ) : (
            <div className="grid gap-2.5">
              {[t("lan.address"), t("lan.port"), t("lan.pin")].map((fieldLabel) => (
                <div
                  key={fieldLabel}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 opacity-60"
                >
                  <span className="block text-[0.71875rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {fieldLabel}
                  </span>
                  <span className="font-tabular mt-0.5 block text-[0.9375rem] text-[var(--text-muted)]">---</span>
                </div>
              ))}
              <p className="mt-1 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">{t("ui.manualUnavailable")}</p>
            </div>
          )}

          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-[0.78125rem] text-[var(--text-secondary)]">
            <Radio size={15} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>{t("lan.manualHint")}</span>
          </div>
        </Card>
      </div>

      {peers.length > 0 && <TrustedDevicesCard snapshot={snapshot} peers={peers} onRevoke={removePeer} />}
    </div>
  );
}

export function ConnectionIndicator({ snapshot }: { snapshot: Snapshot }) {
  const { t, i18n } = useTranslation();
  const name = snapshot.peer?.device_name;
  const latencyText =
    snapshot.latencyMs !== null
      ? new Intl.NumberFormat(i18n.resolvedLanguage, {
          style: "unit",
          unit: "millisecond",
          unitDisplay: "short",
          maximumFractionDigits: 0,
        }).format(snapshot.latencyMs)
      : null;

  return (
    <div
      aria-live="polite"
      className="mt-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5"
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${
            name ? "bg-[var(--status-connected)]" : "bg-[var(--text-muted)]"
          }`}
        />
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-[var(--text-primary)]">
          {name ?? t("lan.notConnected")}
        </span>
        {latencyText && (
          <span className="font-tabular rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[var(--text-secondary)]">
            {latencyText}
          </span>
        )}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 text-[0.71875rem] text-[var(--text-secondary)]">
        {name ? (
          <>
            <ShieldCheck size={13} strokeWidth={1.75} className="shrink-0 text-[var(--status-connected)]" aria-hidden="true" />
            <span className="truncate">{t("sidebar.tlsActive")}</span>
          </>
        ) : (
          <>
            {snapshot.hasLan ? (
              <Wifi size={13} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            ) : (
              <WifiOff size={13} strokeWidth={1.75} className="shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
            )}
            <span className="truncate">{t(snapshot.hasLan ? "sidebar.standby" : "lan.noLan")}</span>
          </>
        )}
      </div>
    </div>
  );
}

export function ConnectedDeviceHero({
  snapshot,
  controls,
}: {
  snapshot: Snapshot;
  controls?: ControlsState;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const status = snapshot.deviceStatus;
  const name = snapshot.peer?.device_name;
  const features = status?.features ?? [];
  const locale = i18n.resolvedLanguage;

  if (!name) return null;

  const formatUnit = (value: number, unit: "millisecond" | "gigabyte") =>
    new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: 1 }).format(
      value,
    );

  async function runAction(command: "send_encrypted_ping" | "disconnect_current" | "toggle_phone_ring") {
    setPending(true);
    try {
      await invoke(command);
      if (command === "send_encrypted_ping") {
        toast.success(t("ui.pingSuccess"));
      } else if (command === "disconnect_current") {
        toast.info(t("ui.disconnectedNotice"));
      } else if (command === "toggle_phone_ring") {
        toast.info(t(controls?.ringing ? "ui.ringStopped" : "ui.ringStarted"));
      }
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setPending(false);
    }
  }

  const battery = status ? Math.min(100, Math.max(0, status.batteryLevel)) : null;
  const batteryLow = battery !== null && battery < 15;
  const freeGb = status ? status.freeStorageBytes / 1e9 : null;
  const storageFill = freeGb !== null ? Math.min(100, Math.max(8, (freeGb / 128) * 100)) : 0;

  return (
    <Card elevated aria-label={t("lan.connection")}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--status-connected-border)] bg-[var(--status-connected-subtle)] text-[var(--status-connected)]"
          >
            <Smartphone size={22} strokeWidth={1.75} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 font-[var(--font-display)] text-[1.125rem] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                {name}
              </h2>
              <Badge variant="connected" dot>
                {t("lan.encrypted")}
              </Badge>
            </div>
            <p className="mt-1 mb-0 font-tabular text-[0.78125rem] text-[var(--text-secondary)]">
              {snapshot.peerIp ? `${t("ui.localIpLabel")}: ${snapshot.peerIp}` : t("sidebar.localOnly")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" disabled={pending} onClick={() => void runAction("send_encrypted_ping")}>
            <Activity size={14} strokeWidth={1.75} aria-hidden="true" />
            {t("lan.testPing")}
          </Button>
          {features.includes("ring") && (
            <Button
              variant={controls?.ringing ? "primary" : "secondary"}
              size="sm"
              disabled={!controls || pending}
              onClick={() => void runAction("toggle_phone_ring")}
            >
              <BellRing size={14} strokeWidth={1.75} aria-hidden="true" />
              {t(controls?.ringing ? "phase3.stopRing" : "phase3.findPhone")}
            </Button>
          )}
          <Button
            variant="danger-subtle"
            size="sm"
            disabled={pending}
            onClick={() => void runAction("disconnect_current")}
          >
            <Unplug size={14} strokeWidth={1.75} aria-hidden="true" />
            {t("lan.disconnect")}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {/* Battery Gauge */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          <div className="flex items-center justify-between text-[0.75rem] text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5 font-medium">
              {status?.isCharging ? (
                <BatteryCharging size={14} strokeWidth={1.75} className="text-[var(--status-connected)]" aria-hidden="true" />
              ) : (
                <Battery
                  size={14}
                  strokeWidth={1.75}
                  className={batteryLow ? "text-[var(--status-warning)]" : "text-[var(--text-muted)]"}
                  aria-hidden="true"
                />
              )}
              {t("lan.battery")}
            </span>
            {status?.isCharging && (
              <span className="text-[0.71875rem] font-medium text-[var(--status-connected)]">{t("lan.charging")}</span>
            )}
          </div>
          <p
            className={`font-tabular mt-1.5 mb-2 text-[1.125rem] font-semibold ${
              batteryLow ? "text-[var(--status-warning)]" : "text-[var(--text-primary)]"
            }`}
          >
            {battery !== null
              ? new Intl.NumberFormat(locale, { style: "percent" }).format(battery / 100)
              : t("lan.pending")}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]">
            <div
              className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
              style={{
                transform: `scaleX(${(battery ?? 0) / 100})`,
                background: batteryLow
                  ? "var(--status-warning)"
                  : status?.isCharging
                    ? "var(--status-connected)"
                    : "var(--accent-primary)",
              }}
            />
          </div>
        </div>

        {/* Free Storage Gauge */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          <div className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--text-secondary)]">
            <HardDrive size={14} strokeWidth={1.75} className="text-[var(--text-muted)]" aria-hidden="true" />
            {t("lan.space")}
          </div>
          <p className="font-tabular mt-1.5 mb-2 text-[1.125rem] font-semibold text-[var(--text-primary)]">
            {freeGb !== null ? formatUnit(freeGb, "gigabyte") : t("lan.pending")}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]">
            <div
              className="h-full origin-left rounded-full bg-[var(--accent-primary)] opacity-85 transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${storageFill / 100})` }}
            />
          </div>
        </div>

        {/* Latency Metric */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
          <div className="flex items-center justify-between text-[0.75rem] font-medium text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5">
              <Activity size={14} strokeWidth={1.75} className="text-[var(--text-muted)]" aria-hidden="true" />
              {t("lan.latency")}
            </span>
            <span className="text-[0.6875rem] uppercase tracking-wider text-[var(--text-muted)]">LAN</span>
          </div>
          <p className="font-tabular mt-1.5 mb-2 text-[1.125rem] font-semibold text-[var(--text-primary)]">
            {snapshot.latencyMs === null ? t("lan.pending") : formatUnit(snapshot.latencyMs, "millisecond")}
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]">
            <div
              className="h-full origin-left rounded-full bg-[var(--status-connected)] transition-transform duration-300 ease-out"
              style={{
                transform: `scaleX(${
                  snapshot.latencyMs === null ? 0 : Math.max(0.18, 1 - Math.min(snapshot.latencyMs, 80) / 100)
                })`,
              }}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}

export function DashboardEmptyState({
  snapshot,
  onOpenPairing,
}: {
  snapshot: Snapshot;
  onOpenPairing: () => void;
}) {
  const { t } = useTranslation();
  const { peers } = useTrustedPeers(snapshot);

  return (
    <Card elevated>
      <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
          >
            <Link2 size={22} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 font-[var(--font-display)] text-[1.125rem] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              {t("ui.dashboardEmptyTitle")}
            </h2>
            <p className="mt-1 mb-0 max-w-xl text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
              {t("ui.dashboardEmptyHint")}
            </p>
            {peers.length > 0 && (
              <p className="mt-2.5 mb-0 flex items-center gap-2 text-[0.8125rem] font-medium text-[var(--accent-text)]">
                <Smartphone size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{t("ui.dashboardSavedHint", { count: peers.length })}</span>
              </p>
            )}
          </div>
        </div>
        <Button variant="primary" onClick={onOpenPairing} className="shrink-0">
          <QrCode size={15} strokeWidth={1.75} aria-hidden="true" />
          {t("ui.goToPairing")}
        </Button>
      </div>

      {peers.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-hairline)] pt-3.5">
          <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t("lan.trusted")}:
          </span>
          {peers.map((peer) => (
            <Badge key={peer.device_id} variant="neutral">
              {peer.device_name}
            </Badge>
          ))}
        </div>
      )}
    </Card>
  );
}

export function SecuritySettings({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { peers, removePeer } = useTrustedPeers(snapshot);
  const [policy, setPolicy] = useState<Policy>();
  const [pending, setPending] = useState(false);
  const phase = snapshot.phase;

  useEffect(() => {
    if (phase !== "ready" && phase !== "connected") return;
    let disposed = false;
    void invoke<Policy>("get_session_policy")
      .then((value) => {
        if (!disposed) setPolicy(value);
      })
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [phase]);

  async function savePolicy(next: Policy) {
    setPending(true);
    try {
      await invoke("set_session_policy", { policy: next });
      setPolicy(next);
      toast.success(t("ui.policySaved"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-4">
      <Card
        title={t("lan.security")}
        description={t("ui.settingsSecuritySubtitle")}
        icon={<ShieldCheck size={17} strokeWidth={1.75} />}
        aria-label={t("lan.security")}
      >
        <Select
          label={t("lan.policy")}
          value={policy ?? ""}
          disabled={pending || !policy}
          className="max-w-sm"
          onChange={(event) => void savePolicy(event.currentTarget.value as Policy)}
        >
          <option value="" disabled>
            {t("lan.pending")}
          </option>
          <option value="7d">{t("lan.week")}</option>
          <option value="30d">{t("lan.month")}</option>
          <option value="always_ask_on_reboot">{t("lan.restart")}</option>
        </Select>
      </Card>

      <TrustedDevicesCard snapshot={snapshot} peers={peers} onRevoke={removePeer} />
    </div>
  );
}
