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
import {
  Badge,
  Button,
  ConfirmModal,
  InsetGroup,
  InsetRow,
  Modal,
  SectionHeading,
  Select,
  useToast,
} from "../components/ui";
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

function CopyListRow({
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
    <InsetRow className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <span className="block text-[0.71875rem] font-medium text-[var(--text-muted)]">{label}</span>
        <span className="font-tabular mt-0.5 block truncate text-[0.96875rem] font-medium text-[var(--text-primary)]">
          {displayValue}
        </span>
      </div>
      <Button
        variant="ghost"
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
    </InsetRow>
  );
}

export function TrustedDevicesCard({
  snapshot,
  peers,
  onRevoke,
  helpText,
  className = "",
}: {
  snapshot: Snapshot;
  peers: Peer[];
  onRevoke: (deviceId: string) => Promise<void>;
  helpText?: string;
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
    <section className={className} aria-label={t("lan.trusted")}>
      <SectionHeading
        title={t("lan.trusted")}
        icon={<Smartphone size={16} strokeWidth={1.75} />}
        helpText={helpText}
      />
      <InsetGroup>
        {peers.length === 0 ? (
          <InsetRow>
            <p className="m-0 text-[0.84375rem] text-[var(--text-secondary)]">{t("lan.noPeers")}</p>
          </InsetRow>
        ) : (
          peers.map((peer) => {
            const isCurrent = snapshot.peer?.device_id === peer.device_id;
            return (
              <InsetRow key={peer.device_id} className="flex flex-wrap items-center justify-between gap-3">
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
              </InsetRow>
            );
          })
        )}
      </InsetGroup>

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
    </section>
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

  // CONNECTED: Clean Device Header + Quick Switch + Inset Grouped Authorized Devices
  if (isConnected && snapshot.peer) {
    const status = snapshot.deviceStatus;
    return (
      <div className="grid gap-6">
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SectionHeading title={t("ui.activeSessionTitle")} icon={<ShieldCheck size={16} strokeWidth={1.75} />} />
            <InsetGroup elevated>
              <InsetRow className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--status-connected-badge-bg)] text-[var(--status-connected-badge-text)]"
                  >
                    <Smartphone size={19} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="m-0 truncate font-[var(--font-display)] text-[1.0625rem] font-bold tracking-[-0.03em] text-[var(--text-primary)]">
                      {snapshot.peer.device_name}
                    </h3>
                    <p className="mt-0.5 mb-0 font-tabular text-[0.78125rem] text-[var(--text-secondary)]">
                      {snapshot.peerIp ?? t("ui.localNetwork")}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={sessionBusy}
                    onClick={() => void runSessionAction("send_encrypted_ping")}
                  >
                    <Activity size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("lan.testPing")}
                  </Button>
                  <Button
                    variant="danger-subtle"
                    size="sm"
                    disabled={sessionBusy}
                    onClick={() => void runSessionAction("disconnect_current")}
                  >
                    <Unplug size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("ui.disconnectNow")}
                  </Button>
                </div>
              </InsetRow>

              <div className="grid grid-cols-3 divide-x divide-[var(--divider-subtle)] border-t border-[var(--divider-subtle)]">
                <div className="px-4 py-3">
                  <span className="block text-[0.71875rem] text-[var(--text-muted)]">{t("lan.battery")}</span>
                  <span
                    className={`font-tabular mt-0.5 block text-[1rem] font-medium ${
                      status && status.batteryLevel < 15 ? "text-[var(--status-warning)]" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {status
                      ? new Intl.NumberFormat(locale, { style: "percent" }).format(status.batteryLevel / 100)
                      : t("lan.pending")}
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="block text-[0.71875rem] text-[var(--text-muted)]">{t("lan.space")}</span>
                  <span className="font-tabular mt-0.5 block text-[1rem] font-medium text-[var(--text-primary)]">
                    {status ? formatUnit(status.freeStorageBytes / 1e9, "gigabyte") : t("lan.pending")}
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="block text-[0.71875rem] text-[var(--text-muted)]">{t("lan.latency")}</span>
                  <span className="font-tabular mt-0.5 block text-[1rem] font-medium text-[var(--text-primary)]">
                    {snapshot.latencyMs === null ? t("lan.pending") : formatUnit(snapshot.latencyMs, "millisecond")}
                  </span>
                </div>
              </div>
            </InsetGroup>
          </div>

          <div className="lg:col-span-5">
            <SectionHeading title={t("ui.pairAnotherTitle")} icon={<QrCode size={16} strokeWidth={1.75} />} />
            <InsetGroup>
              <InsetRow>
                <p className="mt-0 mb-3 text-[0.8125rem] leading-relaxed text-[var(--text-secondary)]">
                  {t("ui.pairAnotherHint")}
                </p>
                <ol className="m-0 mb-4 grid list-none gap-2 p-0 text-[0.8125rem] text-[var(--text-secondary)]">
                  {[t("ui.pairAnotherStep1"), t("ui.pairAnotherStep2"), t("ui.pairAnotherStep3")].map((step, i) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="font-tabular mt-0.5 text-[0.75rem] font-semibold text-[var(--accent-text)]">
                        {i + 1}.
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
              </InsetRow>
            </InsetGroup>
          </div>
        </div>

        <TrustedDevicesCard snapshot={snapshot} peers={peers} onRevoke={removePeer} />
      </div>
    );
  }

  // DISCONNECTED: Clean Side-by-Side Split Assistant (QR Left + Copyable Inset List Right)
  const seconds = Math.ceil(remaining / 1000);
  const clock = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "short",
  }).format(seconds);
  const activeGrant = grant && remaining > 0 ? grant : undefined;
  const issue = snapshot.pairingResult;

  return (
    <div ref={pulseScope} className="grid gap-6">
      {(!snapshot.hasLan || snapshot.phase !== "ready" || issue) && (
        <div
          role="status"
          className="flex items-center gap-2.5 border-b border-[var(--status-warning-border)] pb-2.5 text-[0.8125rem] font-medium text-[var(--status-warning)]"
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

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left: Quick Pairing (QR Code) */}
        <div className="lg:col-span-6">
          <SectionHeading
            title={t("ui.qrCardTitle")}
            icon={<QrCode size={16} strokeWidth={1.75} />}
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
          />
          <InsetGroup elevated>
            <InsetRow className="flex flex-col items-center py-6">
              <div className="flex h-[212px] w-[212px] items-center justify-center rounded-xl bg-white p-3">
                {activeGrant ? (
                  <QRCodeSVG
                    value={JSON.stringify(activeGrant.qr)}
                    title={t("lan.qrLabel")}
                    width={188}
                    height={188}
                    marginSize={2}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 px-4 text-center text-[#111317]">
                    <QrCode size={34} strokeWidth={1.5} className="text-[#6B7280]" aria-hidden="true" />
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
                <div className="mt-4 w-full max-w-[17rem]">
                  <div className="mb-1.5 flex items-center justify-between text-[0.78125rem]">
                    <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <span className="relative flex h-2.5 w-2.5 items-center justify-center">
                        <span className="pairing-pulse-ring absolute inset-0 rounded-full bg-[var(--accent-primary)]" />
                        <span className="relative h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                      </span>
                      {t("lan.expires")}
                    </span>
                    <span className="font-tabular font-medium text-[var(--text-primary)]">{clock}</span>
                  </div>
                  <div
                    className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]"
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
                </div>
              )}
            </InsetRow>

            <InsetRow>
              <ol className="m-0 grid list-none gap-1.5 p-0 text-[0.8125rem] text-[var(--text-secondary)]">
                {[t("ui.qrStep1"), t("ui.qrStep2"), t("ui.qrStep3")].map((step, index) => (
                  <li key={step} className="flex items-start gap-2.5">
                    <span className="font-tabular text-[0.75rem] font-semibold text-[var(--accent-text)]">
                      {index + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </InsetRow>
          </InsetGroup>
        </div>

        {/* Right: Manual Pairing (Always Open Copyable Inset List — Zero Stacked Boxes) */}
        <div className="lg:col-span-6">
          <SectionHeading title={t("ui.manualCardTitle")} icon={<KeyRound size={16} strokeWidth={1.75} />} />
          <InsetGroup>
            <InsetRow>
              <p className="m-0 text-[0.8125rem] text-[var(--text-secondary)]">{t("ui.manualWhenToUse")}</p>
            </InsetRow>

            {activeGrant ? (
              <>
                {activeGrant.ips.map((ip) => (
                  <CopyListRow
                    key={ip}
                    label={t("lan.address")}
                    displayValue={ip}
                    copyValue={ip}
                    copyAriaLabel={t("lan.copyAddress", { ip })}
                    toastMessage={t("ui.copiedIp")}
                  />
                ))}
                <CopyListRow
                  label={t("lan.port")}
                  displayValue={String(activeGrant.port)}
                  copyValue={String(activeGrant.port)}
                  copyAriaLabel={t("lan.copyPort")}
                  toastMessage={t("ui.copiedPort")}
                />
                <CopyListRow
                  label={t("lan.pin")}
                  displayValue={`${activeGrant.manualPin.slice(0, 3)}-${activeGrant.manualPin.slice(3)}`}
                  copyValue={activeGrant.manualPin}
                  copyAriaLabel={t("lan.copyPin")}
                  toastMessage={t("ui.copiedPin")}
                />
              </>
            ) : (
              <>
                {[t("lan.address"), t("lan.port"), t("lan.pin")].map((fieldLabel) => (
                  <InsetRow key={fieldLabel} className="opacity-55">
                    <span className="block text-[0.71875rem] font-medium text-[var(--text-muted)]">{fieldLabel}</span>
                    <span className="font-tabular mt-0.5 block text-[0.9375rem] text-[var(--text-muted)]">---</span>
                  </InsetRow>
                ))}
              </>
            )}
          </InsetGroup>
        </div>
      </div>

      {peers.length > 0 && <TrustedDevicesCard snapshot={snapshot} peers={peers} onRevoke={removePeer} />}
    </div>
  );
}

// Subtle borderless Sidebar Footer Status (single 1px top hairline only!)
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
      className="mt-auto border-t border-[var(--divider-subtle)] px-2 pt-3 pb-1"
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-2 w-2 shrink-0 rounded-full ${
            name ? "bg-[var(--status-connected-badge-dot)]" : "bg-[var(--text-muted)]"
          }`}
        />
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-[var(--text-primary)]">
          {name ?? t("lan.notConnected")}
        </span>
        {latencyText && (
          <span className="font-tabular text-[0.71875rem] font-medium text-[var(--text-secondary)]">
            {latencyText}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[0.71875rem] text-[var(--text-muted)]">
        {name ? (
          <>
            <ShieldCheck size={12} strokeWidth={1.75} className="shrink-0 text-[var(--status-connected-badge-dot)]" aria-hidden="true" />
            <span className="truncate">{t("sidebar.tlsActive")}</span>
          </>
        ) : (
          <>
            {snapshot.hasLan ? (
              <Wifi size={12} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
            ) : (
              <WifiOff size={12} strokeWidth={1.75} className="shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
            )}
            <span className="truncate">{t(snapshot.hasLan ? "sidebar.standby" : "lan.noLan")}</span>
          </>
        )}
      </div>
    </div>
  );
}

// Dashboard Top: ONE unified surface with Telemetry Strip separated by 1px vertical dividers (Zero 3 sub-cards!)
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

  return (
    <InsetGroup elevated aria-label={t("lan.connection")}>
      {/* Upper Band: Identity + Quick Session Actions */}
      <InsetRow className="flex flex-wrap items-center justify-between gap-4 py-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--status-connected-badge-bg)] text-[var(--status-connected-badge-text)]"
          >
            <Smartphone size={21} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 truncate font-[var(--font-display)] text-[1.1875rem] font-bold tracking-[-0.03em] text-[var(--text-primary)]">
              {name}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 font-tabular text-[0.78125rem] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--status-connected-badge-dot)]" />
                <span>{snapshot.peerIp ?? t("sidebar.localOnly")}</span>
              </span>
            </div>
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
      </InsetRow>

      {/* Lower Band: Clean Telemetry Strip separated ONLY by subtle 1px vertical dividers */}
      <div className="grid grid-cols-1 divide-y divide-[var(--divider-subtle)] border-t border-[var(--divider-subtle)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {/* Battery */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 sm:block">
          <div className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--text-muted)]">
            {status?.isCharging ? (
              <BatteryCharging size={14} strokeWidth={1.75} className="text-[var(--status-connected-badge-dot)]" aria-hidden="true" />
            ) : (
              <Battery
                size={14}
                strokeWidth={1.75}
                className={batteryLow ? "text-[var(--status-warning)]" : "text-[var(--text-muted)]"}
                aria-hidden="true"
              />
            )}
            <span>{t("lan.battery")}</span>
            {status?.isCharging && (
              <span className="text-[0.71875rem] text-[var(--status-connected-badge-text)]">· {t("lan.charging")}</span>
            )}
          </div>
          <p
            className={`font-tabular m-0 text-[1.375rem] font-medium tracking-[-0.02em] sm:mt-1 ${
              batteryLow ? "text-[var(--status-warning)]" : "text-[var(--text-primary)]"
            }`}
          >
            {battery !== null
              ? new Intl.NumberFormat(locale, { style: "percent" }).format(battery / 100)
              : t("lan.pending")}
          </p>
        </div>

        {/* Free Storage */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 sm:block">
          <div className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--text-muted)]">
            <HardDrive size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{t("lan.space")}</span>
          </div>
          <p className="font-tabular m-0 text-[1.375rem] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:mt-1">
            {freeGb !== null ? formatUnit(freeGb, "gigabyte") : t("lan.pending")}
          </p>
        </div>

        {/* Latency */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 sm:block">
          <div className="flex items-center gap-1.5 text-[0.75rem] font-medium text-[var(--text-muted)]">
            <Activity size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{t("lan.latency")}</span>
          </div>
          <p className="font-tabular m-0 text-[1.375rem] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:mt-1">
            {snapshot.latencyMs === null ? t("lan.pending") : formatUnit(snapshot.latencyMs, "millisecond")}
          </p>
        </div>
      </div>
    </InsetGroup>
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
    <InsetGroup elevated>
      <InsetRow className="flex flex-col items-start justify-between gap-5 py-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
          >
            <Link2 size={21} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 font-[var(--font-display)] text-[1.125rem] font-bold tracking-[-0.03em] text-[var(--text-primary)]">
              {t("ui.dashboardEmptyTitle")}
            </h2>
            <p className="mt-1 mb-0 max-w-xl text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
              {t("ui.dashboardEmptyHint")}
            </p>
            {peers.length > 0 && (
              <p className="mt-2 mb-0 flex items-center gap-1.5 text-[0.8125rem] font-medium text-[var(--accent-text)]">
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
      </InsetRow>

      {peers.length > 0 && (
        <InsetRow className="flex flex-wrap items-center gap-2 py-3">
          <span className="text-[0.75rem] font-medium text-[var(--text-muted)]">{t("lan.trusted")}:</span>
          {peers.map((peer) => (
            <Badge key={peer.device_id} variant="neutral">
              {peer.device_name}
            </Badge>
          ))}
        </InsetRow>
      )}
    </InsetGroup>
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

  const policyOptions = [
    { value: "7d", label: t("lan.week") },
    { value: "30d", label: t("lan.month") },
    { value: "always_ask_on_reboot", label: t("lan.restart") },
  ];

  return (
    <div className="grid gap-6">
      <section aria-label={t("lan.security")}>
        <SectionHeading
          title={t("lan.security")}
          icon={<ShieldCheck size={16} strokeWidth={1.75} />}
          helpText={t("ui.helpSecurity")}
        />
        <InsetGroup>
          <InsetRow className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">{t("lan.policy")}</span>
            <Select
              value={policy ?? ""}
              placeholder={t("lan.pending")}
              disabled={pending || !policy}
              options={policyOptions}
              className="w-full sm:w-64"
              onChange={(next) => void savePolicy(next as Policy)}
            />
          </InsetRow>
        </InsetGroup>
      </section>

      <TrustedDevicesCard
        snapshot={snapshot}
        peers={peers}
        onRevoke={removePeer}
        helpText={t("ui.helpTrusted")}
      />
    </div>
  );
}
