import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Bell,
  BellOff,
  Check,
  Clipboard,
  Copy,
  ExternalLink,
  History,
  Link2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  ConfirmModal,
  Input,
  InsetGroup,
  InsetRow,
  Modal,
  SectionHeading,
  Switch,
  useToast,
} from "../components/ui";
import { errorKey, type Snapshot } from "./api";
import type { ControlsState } from "./PhaseThree";

export interface ConversationMessage {
  id: string;
  sender: string;
  text: string;
  ts: number;
}

export interface Notice {
  notifId: string;
  appPackage: string;
  appName: string;
  title: string;
  body: string;
  messages?: ConversationMessage[];
  isSilent?: boolean;
  canReply: boolean;
  receivedAt: number;
}

export interface TwoFaEntry {
  id: string;
  code: string;
  sender: string;
  appName: string;
  appPackage: string;
  receivedAt: number;
  expiresAt: number;
}

export interface ClipboardHistoryItem {
  id: string;
  text: string;
  source: string;
  ts: number;
}

export interface Exchange {
  notifications: Notice[];
  appIcons?: Record<string, string>;
  twoFa?: TwoFaEntry[];
  clipboardHistory?: ClipboardHistoryItem[];
  focusUntil: number | null;
  muted: string[];
  clipboardAuto: boolean;
}

export function useExchange() {
  const [value, setValue] = useState<Exchange | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let changed = false;
    let dispose: (() => void) | undefined;
    void (async () => {
      dispose = await listen<Exchange>("lan:exchange-changed", (event) => {
        changed = true;
        if (active) setValue(event.payload);
      });
      if (!active) {
        dispose();
        return;
      }
      const snapshot = await invoke<Exchange>("get_exchange_state");
      if (active && !changed) setValue(snapshot);
    })().catch(() => {
      if (active && !changed) setValue(null);
    });
    return () => {
      active = false;
      dispose?.();
    };
  }, []);
  return value;
}

function useExchangeCommand() {
  const { t } = useTranslation();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function run(command: string, args?: Record<string, unknown>, successKey?: string) {
    setPending(true);
    try {
      await invoke(command, args);
      if (successKey) toast.success(t(successKey));
      return true;
    } catch (error) {
      toast.error(t(errorKey(error)));
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, run };
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

function formatCodeDisplay(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  return code;
}

function AppIconAvatar({
  iconSrc,
  appName,
  size = "md",
}: {
  iconSrc?: string;
  appName: string;
  size?: "sm" | "md";
}) {
  const [broken, setBroken] = useState(false);
  const letter = (appName.trim().charAt(0) || "?").toUpperCase();
  const isSm = size === "sm";

  if (iconSrc && !broken) {
    return (
      <img
        src={iconSrc}
        alt=""
        aria-hidden="true"
        onError={() => setBroken(true)}
        className={
          isSm
            ? "h-4 w-4 shrink-0 rounded-[4px] object-cover"
            : "h-9 w-9 shrink-0 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] object-cover"
        }
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={
        isSm
          ? "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-[var(--accent-subtle)] text-[0.625rem] font-bold text-[var(--accent-text)]"
          : "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-[var(--font-display)] text-[0.875rem] font-bold text-[var(--accent-text)]"
      }
    >
      {letter}
    </span>
  );
}

// Unified Inset Grouped List for Dashboard Left Column (Zero duplicate cards!)
export function DeviceControlsList({
  exchange,
  snapshot,
  controls,
}: {
  exchange: Exchange | null;
  snapshot: Snapshot;
  controls?: ControlsState;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { pending, run } = useExchangeCommand();
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string>();
  const [shakeKey, setShakeKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const clipboardHistory = exchange?.clipboardHistory ?? [];

  const features = snapshot.deviceStatus?.features ?? [];
  const inputSupported = features.includes("input");
  const clipboardSupported = features.includes("clipboard");
  const linksSupported = features.includes("links");
  const focusActive = !!exchange?.focusUntil;
  const focusTime = exchange?.focusUntil
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }).format(exchange.focusUntil)
    : null;

  async function handleSendLink(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !linksSupported) return;
    const trimmed = url.trim();
    if (!trimmed || !isValidHttpUrl(trimmed)) {
      const message = t("exchange.invalidLink");
      setUrlError(message);
      setShakeKey((value) => value + 1);
      toast.warning(message);
      return;
    }
    setUrlError(undefined);
    const sent = await run("send_link", { url: trimmed }, "exchange.linkSent");
    if (sent) {
      setUrl("");
    } else {
      setShakeKey((value) => value + 1);
    }
  }

  return (
    <section aria-label={t("phase3.devices")}>
      <SectionHeading title={t("phase3.devices")} icon={<Sliders size={16} strokeWidth={1.75} />} />
      <InsetGroup>
        <InsetRow>
          <Switch
            id="allow-remote-control"
            checked={controls?.input ?? true}
            disabled={!controls || !inputSupported || pending}
            label={t("phase3.enableInput")}
            description={inputSupported ? t("ui.remoteShortHint") : t("exchange.updatePeer")}
            onChange={(enabled) =>
              void run(
                "remote_input_permission",
                { enabled },
                enabled ? "ui.remoteEnabled" : "ui.remoteDisabled",
              )
            }
          />
        </InsetRow>

        <InsetRow>
          <div className="flex items-start justify-between gap-4 py-1">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                  {t("ui.focusModeLabel")}
                </span>
                {focusActive && (
                  <Badge variant="warning" dot>
                    {focusTime ? t("ui.focusActiveUntil", { time: focusTime }) : t("ui.active")}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 mb-0 text-[0.78125rem] leading-snug text-[var(--text-secondary)]">
                {t("ui.focusModeHint")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={focusActive}
              aria-label={t("ui.focusModeLabel")}
              disabled={pending || !exchange}
              className="vault-switch-track mt-0.5"
              onClick={() =>
                void run(
                  "set_notification_focus",
                  { paused: !focusActive },
                  focusActive ? "ui.focusDisabled" : "ui.focusEnabled",
                )
              }
            >
              <span className="vault-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        </InsetRow>

        <InsetRow>
          <div className="flex flex-wrap items-center justify-between gap-3 py-0.5">
            <div className="min-w-0">
              <p className="m-0 text-[0.875rem] font-medium text-[var(--text-primary)]">
                {t("ui.clipboardActionTitle")}
              </p>
              <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                {t("ui.clipboardActionHint")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setHistoryOpen(true)}
              >
                <History size={14} strokeWidth={1.75} aria-hidden="true" />
                {t("clipboardHistory.button")}
                {clipboardHistory.length > 0 && (
                  <span className="font-tabular text-[0.71875rem] text-[var(--text-muted)]">
                    ({clipboardHistory.length})
                  </span>
                )}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={pending || !clipboardSupported}
                onClick={() => void run("send_clipboard", undefined, "exchange.sent")}
              >
                <Clipboard size={14} strokeWidth={1.75} aria-hidden="true" />
                {t("ui.sendAction")}
              </Button>
            </div>
          </div>
          {snapshot.peer && !features.length && (
            <p className="mt-2 mb-0 text-[0.78125rem] text-[var(--status-warning)]">{t("exchange.updatePeer")}</p>
          )}
        </InsetRow>

        <InsetRow>
          <form className="grid gap-2.5 py-0.5" noValidate onSubmit={(event) => void handleSendLink(event)}>
            <label htmlFor="send-phone-link" className="text-[0.875rem] font-medium text-[var(--text-primary)]">
              {t("exchange.openLink")}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <Input
                id="send-phone-link"
                type="url"
                autoComplete="off"
                maxLength={2048}
                value={url}
                disabled={!linksSupported || pending}
                placeholder={t("ui.sendLinkPlaceholder")}
                leadingIcon={<ExternalLink size={15} strokeWidth={1.75} />}
                error={urlError}
                shakeKey={shakeKey}
                className="flex-1"
                onChange={(event) => {
                  setUrl(event.currentTarget.value);
                  if (urlError) setUrlError(undefined);
                }}
              />
              <Button
                variant="primary"
                type="submit"
                disabled={pending || !linksSupported}
                className="sm:h-[2.45rem]"
              >
                <Link2 size={15} strokeWidth={1.75} aria-hidden="true" />
                {t("exchange.sendLink")}
              </Button>
            </div>
          </form>
        </InsetRow>
      </InsetGroup>

      <Modal
        open={historyOpen}
        title={t("clipboardHistory.title")}
        description={t("clipboardHistory.subtitle")}
        onClose={() => setHistoryOpen(false)}
        icon={
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
          >
            <History size={18} strokeWidth={1.75} />
          </span>
        }
      >
        <div className="grid gap-3">
          {clipboardHistory.length > 0 && (
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                disabled={pending}
                onClick={() => void run("clear_clipboard_history", undefined, "clipboardHistory.cleared")}
              >
                <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                {t("clipboardHistory.clear")}
              </Button>
            </div>
          )}

          {clipboardHistory.length === 0 ? (
            <p className="m-0 py-6 text-center text-[0.84375rem] text-[var(--text-secondary)]">
              {t("clipboardHistory.empty")}
            </p>
          ) : (
            <div className="max-h-[52vh] overflow-y-auto pr-1">
              <InsetGroup>
                {clipboardHistory.map((item) => {
                  const isCopied = copiedId === item.id;
                  const time = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }).format(item.ts);
                  return (
                    <InsetRow key={item.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="m-0 line-clamp-2 break-words text-[0.84375rem] leading-snug text-[var(--text-primary)]">
                          {item.text}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-[0.71875rem] text-[var(--text-muted)]">
                          <span>
                            {item.source === "phone"
                              ? t("clipboardHistory.fromPhone")
                              : t("clipboardHistory.fromPc")}
                          </span>
                          <span>·</span>
                          <span className="font-tabular">{time}</span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        data-copied={isCopied}
                        title={t("clipboardHistory.copy")}
                        aria-label={t("clipboardHistory.copy")}
                        onClick={() => {
                          void run("copy_clipboard_history_item", { id: item.id }, "clipboardHistory.copied").then(
                            (ok) => {
                              if (ok) {
                                setCopiedId(item.id);
                                window.setTimeout(() => {
                                  setCopiedId((cur) => (cur === item.id ? null : cur));
                                }, 1800);
                              }
                            },
                          );
                        }}
                      >
                        <span className="vault-copy-glyphs">
                          <Copy className="vault-copy-idle" size={15} strokeWidth={1.75} aria-hidden="true" />
                          <Check className="vault-copy-done" size={15} strokeWidth={1.85} aria-hidden="true" />
                        </span>
                      </Button>
                    </InsetRow>
                  );
                })}
              </InsetGroup>
            </div>
          )}
        </div>
      </Modal>
    </section>
  );
}

type NotificationFilter = "all" | "2fa" | `app:${string}`;

function TwoFaStrip({
  entries,
  pending,
  onCopy,
  onDismiss,
}: {
  entries: TwoFaEntry[];
  pending: boolean;
  onCopy: (entry: TwoFaEntry) => void;
  onDismiss: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState<string>();

  useEffect(() => {
    if (entries.length === 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [entries.length]);

  const activeEntries = entries.filter((entry) => entry.expiresAt > now);
  if (activeEntries.length === 0) return null;

  return (
    <section aria-label={t("ui.twoFaActiveHeading")} className="grid gap-2.5">
      {activeEntries.map((entry) => {
        const total = Math.max(1, entry.expiresAt - entry.receivedAt);
        const remainingMs = Math.max(0, entry.expiresAt - now);
        const fraction = Math.max(0, Math.min(1, remainingMs / total));
        const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
        const isCopied = copiedId === entry.id;

        return (
          <div
            key={entry.id}
            className="overflow-hidden rounded-[var(--radius-panel)] border border-[var(--accent-border)] bg-[var(--bg-surface)]"
            style={{ boxShadow: "var(--shadow-sm)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                >
                  <ShieldCheck size={19} strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[0.75rem]">
                    <span className="truncate font-semibold text-[var(--text-primary)]">{entry.sender}</span>
                    {entry.appName && entry.appName !== entry.sender && (
                      <>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="truncate text-[var(--text-secondary)]">{entry.appName}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                    <span className="font-tabular text-[var(--accent-text)]">
                      {t("ui.twoFaExpiresIn", { seconds })}
                    </span>
                  </div>
                  <div className="font-tabular mt-1 text-[1.625rem] font-semibold leading-none tracking-[0.1em] text-[var(--text-primary)]">
                    {formatCodeDisplay(entry.code)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    onCopy(entry);
                    setCopiedId(entry.id);
                    window.setTimeout(() => {
                      setCopiedId((current) => (current === entry.id ? undefined : current));
                    }, 1800);
                  }}
                >
                  {isCopied ? (
                    <Check size={14} strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                  )}
                  {isCopied ? t("lan.copied") : t("ui.twoFaCopyCode", { code: entry.code })}
                </Button>
                <button
                  type="button"
                  aria-label={t("ui.dismissTooltip")}
                  title={t("ui.dismissTooltip")}
                  onClick={() => onDismiss(entry.id)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <X size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Smooth 90s countdown rail (GPU scaleX only) */}
            <div className="h-[3px] w-full bg-[var(--bg-surface-active)]" aria-hidden="true">
              <div
                className="h-full w-full origin-left bg-[var(--accent-primary)] transition-transform duration-200 ease-linear"
                style={{ transform: `scaleX(${fraction})` }}
              />
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function NotificationHistory({ exchange, connected }: { exchange: Exchange | null; connected: boolean }) {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [replyTo, setReplyTo] = useState<string>();
  const [draft, setDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const { pending, run } = useExchangeCommand();

  const records = useMemo(() => exchange?.notifications ?? [], [exchange?.notifications]);
  const twoFaEntries = useMemo(() => exchange?.twoFa ?? [], [exchange?.twoFa]);
  const appIcons = useMemo(() => exchange?.appIcons ?? {}, [exchange?.appIcons]);
  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }),
    [i18n.resolvedLanguage],
  );

  // Build dynamic app filter chips ordered by most recent appearance
  const appChips = useMemo(() => {
    const map = new Map<string, { appPackage: string; appName: string; count: number }>();
    for (const notice of records) {
      const existing = map.get(notice.appPackage);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(notice.appPackage, {
          appPackage: notice.appPackage,
          appName: notice.appName,
          count: 1,
        });
      }
    }
    return [...map.values()];
  }, [records]);

  // Reset app filter if the filtered app was cleared/dismissed
  const effectiveFilter: NotificationFilter =
    filter.startsWith("app:") && !appChips.some((chip) => `app:${chip.appPackage}` === filter)
      ? "all"
      : filter;

  const filteredRecords = useMemo(() => {
    if (effectiveFilter === "2fa") return [];
    if (effectiveFilter.startsWith("app:")) {
      const pkg = effectiveFilter.slice(4);
      return records.filter((notice) => notice.appPackage === pkg);
    }
    return records;
  }, [effectiveFilter, records]);

  const totalCount = records.length + twoFaEntries.length;

  return (
    <div className="grid gap-4">
      {/* Clean Filter Pill Bar + Session Count + Clear All */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider-subtle)] pb-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={t("sections.notifications.title")}>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveFilter === "all"}
            onClick={() => setFilter("all")}
            className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-[0.8125rem] font-medium transition-colors duration-140 ${
              effectiveFilter === "all"
                ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <span>{t("ui.filterAll")}</span>
            {records.length > 0 && (
              <span className="font-tabular text-[0.72rem] opacity-80">{records.length}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={effectiveFilter === "2fa"}
            onClick={() => setFilter("2fa")}
            className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-[0.8125rem] font-medium transition-colors duration-140 ${
              effectiveFilter === "2fa"
                ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
            <span>{t("ui.filter2fa")}</span>
            {twoFaEntries.length > 0 && (
              <span className="font-tabular rounded-full bg-[var(--accent-primary)] px-1.5 py-0.2 text-[0.6875rem] font-bold text-[var(--button-ink)]">
                {twoFaEntries.length}
              </span>
            )}
          </button>

          {appChips.map((chip) => {
            const key: NotificationFilter = `app:${chip.appPackage}`;
            const active = effectiveFilter === key;
            return (
              <button
                key={chip.appPackage}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(key)}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[0.8125rem] font-medium transition-colors duration-140 ${
                  active
                    ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                    : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <AppIconAvatar iconSrc={appIcons[chip.appPackage]} appName={chip.appName} size="sm" />
                <span className="max-w-[9rem] truncate">{chip.appName}</span>
                <span className="font-tabular text-[0.72rem] opacity-75">{chip.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-tabular text-[0.75rem] font-medium text-[var(--text-muted)]">
            {t("ui.notificationsCount", { count: totalCount })}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending || totalCount === 0}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            {t("exchange.clear")}
          </Button>
        </div>
      </div>

      {/* Focused Active 2FA Strip (only displayed when active codes exist) */}
      {(effectiveFilter === "all" || effectiveFilter === "2fa") && (
        <TwoFaStrip
          entries={twoFaEntries}
          pending={pending}
          onCopy={(entry) => void run("copy_two_fa_code", { code: entry.code }, "ui.twoFaCopied")}
          onDismiss={(id) => void run("dismiss_two_fa_code", { id })}
        />
      )}

      {/* Notification Center List (Android 15 / macOS grouped conversations with real icons) */}
      {effectiveFilter === "2fa" ? (
        twoFaEntries.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <ShieldCheck size={22} strokeWidth={1.5} className="text-[var(--text-muted)]" aria-hidden="true" />
            <p className="m-0 text-[0.875rem] font-medium text-[var(--text-secondary)]">
              {t("ui.twoFaEmptyFilter")}
            </p>
            <p className="m-0 text-[0.78125rem] text-[var(--text-muted)]">{t("ui.twoFaCtrlCNote")}</p>
          </div>
        ) : null
      ) : filteredRecords.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 py-12 text-center">
          <Bell size={22} strokeWidth={1.5} className="text-[var(--text-muted)]" aria-hidden="true" />
          <p className="m-0 max-w-md text-[0.875rem] text-[var(--text-secondary)]">
            {t(connected ? "exchange.empty" : "exchange.disconnected")}
          </p>
        </div>
      ) : (
        <InsetGroup>
          {filteredRecords.map((notice) => {
            const isMuted = exchange?.muted.includes(notice.appPackage) ?? false;
            const iconSrc = appIcons[notice.appPackage];
            const messages: ConversationMessage[] =
              notice.messages && notice.messages.length > 0
                ? notice.messages
                : notice.body
                  ? [{ id: notice.notifId, sender: notice.title, text: notice.body, ts: notice.receivedAt }]
                  : [];
            const hasMultiple = messages.length > 1;
            const replying = replyTo === notice.notifId;

            return (
              <InsetRow key={notice.notifId} className="group py-3.5">
                <div className="flex items-start gap-3">
                  <AppIconAvatar iconSrc={iconSrc} appName={notice.appName} size="md" />

                  <div className="min-w-0 flex-1">
                    {/* Top Metadata Row: App Name · Time + Discrete Top-Right Actions */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-[0.75rem] text-[var(--text-secondary)]">
                        <span className="truncate font-medium">{notice.appName}</span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <time
                          className="font-tabular shrink-0 text-[var(--text-muted)]"
                          dateTime={new Date(notice.receivedAt).toISOString()}
                        >
                          {timeFormat.format(notice.receivedAt)}
                        </time>
                        {hasMultiple && (
                          <>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="font-tabular shrink-0 text-[0.7rem] text-[var(--text-muted)]">
                              {t("ui.messagesCount", { count: messages.length })}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={pending || isMuted}
                          aria-label={t(isMuted ? "exchange.mutedLabel" : "ui.muteAppTooltip")}
                          title={t(isMuted ? "exchange.mutedLabel" : "ui.muteAppTooltip")}
                          onClick={() =>
                            void run("set_app_muted", { package: notice.appPackage, muted: true }, "exchange.muted")
                          }
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-45"
                        >
                          <BellOff size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          aria-label={t("ui.dismissTooltip")}
                          title={t("ui.dismissTooltip")}
                          onClick={() =>
                            void run("act_on_notification", { id: notice.notifId, action: "DISMISS" })
                          }
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-45"
                        >
                          <X size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Conversation Title */}
                    {notice.title && (
                      <h3 className="mt-0.5 mb-0 truncate text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                        {notice.title}
                      </h3>
                    )}

                    {/* Chronological Message Stack (Preserves all WhatsApp/chat history cleanly!) */}
                    {messages.length > 0 && (
                      <div className={hasMultiple ? "mt-1.5 grid gap-1.5" : "mt-1"}>
                        {messages.map((msg) => {
                          const showSender =
                            hasMultiple &&
                            msg.sender &&
                            msg.sender.toLowerCase() !== notice.title.toLowerCase();
                          return (
                            <div
                              key={msg.id}
                              className="flex items-baseline justify-between gap-3 text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]"
                            >
                              <p className="m-0 min-w-0 flex-1 whitespace-pre-wrap break-words">
                                {showSender && (
                                  <span className="mr-1.5 font-semibold text-[var(--text-primary)]">
                                    {msg.sender}:
                                  </span>
                                )}
                                {msg.text}
                              </p>
                              {hasMultiple && msg.ts > 0 && (
                                <time
                                  className="font-tabular shrink-0 text-[0.6875rem] text-[var(--text-muted)]"
                                  dateTime={new Date(msg.ts).toISOString()}
                                >
                                  {timeFormat.format(msg.ts)}
                                </time>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Quick Inline Reply Action */}
                    {notice.canReply && (
                      <div className="mt-2.5">
                        <Button
                          variant={replying ? "secondary" : "ghost"}
                          size="sm"
                          disabled={pending}
                          aria-expanded={replying}
                          onClick={() => {
                            setDraft("");
                            setReplyTo(replying ? undefined : notice.notifId);
                          }}
                        >
                          <MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />
                          {t("exchange.reply")}
                        </Button>
                      </div>
                    )}

                    <AnimatePresence initial={false}>
                      {replying && (
                        <motion.form
                          initial={reduced ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          transition={{ duration: reduced ? 0 : 0.18, ease: [0.23, 1, 0.32, 1] }}
                          className="overflow-hidden"
                          onSubmit={(event) => {
                            event.preventDefault();
                            if (draft.trim() && !pending) {
                              void run(
                                "act_on_notification",
                                { id: notice.notifId, action: "REPLY", reply: draft.trim() },
                                "exchange.replied",
                              ).then((ok) => {
                                if (ok) {
                                  setReplyTo(undefined);
                                  setDraft("");
                                }
                              });
                            }
                          }}
                        >
                          <div className="mt-2.5 flex flex-col gap-2 border-t border-[var(--divider-subtle)] pt-2.5 sm:flex-row sm:items-center">
                            <Input
                              autoFocus
                              aria-label={t("exchange.replyLabel")}
                              placeholder={t("ui.replyPlaceholder")}
                              maxLength={1024}
                              value={draft}
                              className="flex-1"
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  event.preventDefault();
                                  setReplyTo(undefined);
                                  setDraft("");
                                }
                              }}
                              onChange={(event) => setDraft(event.currentTarget.value)}
                            />
                            <Button
                              variant="primary"
                              size="sm"
                              type="submit"
                              disabled={pending || !draft.trim()}
                              className="sm:h-[2.45rem]"
                            >
                              <Send size={13} strokeWidth={1.85} aria-hidden="true" />
                              {t("exchange.sendReply")}
                            </Button>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </InsetRow>
            );
          })}
        </InsetGroup>
      )}

      <ConfirmModal
        open={confirmClear}
        title={t("ui.clearConfirmTitle")}
        description={t("ui.clearConfirmBody")}
        confirmLabel={t("exchange.clear")}
        variant="danger"
        pending={pending}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          void run("clear_notification_history", undefined, "ui.clearedHistory").then((cleared) => {
            if (cleared) {
              setReplyTo(undefined);
              setConfirmClear(false);
            }
          });
        }}
      />
    </div>
  );
}

export function ExchangeSettings({ exchange }: { exchange: Exchange | null }) {
  const { t } = useTranslation();
  const { pending, run } = useExchangeCommand();

  return (
    <section aria-label={t("exchange.clipboardPrivacy")}>
      <SectionHeading
        title={t("exchange.clipboardPrivacy")}
        icon={<Clipboard size={16} strokeWidth={1.75} />}
        helpText={t("ui.helpClipboard")}
      />
      <InsetGroup>
        <InsetRow>
          <Switch
            checked={exchange?.clipboardAuto ?? false}
            disabled={!exchange || pending}
            label={t("exchange.autoClipboard")}
            description={t("exchange.autoClipboardHint")}
            onChange={(enabled) => void run("set_clipboard_auto", { enabled }, "ui.settingsSaved")}
          />
        </InsetRow>

        {exchange && exchange.muted.length > 0 && (
          <>
            <InsetRow className="py-2.5">
              <span className="text-[0.75rem] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t("exchange.mutedApps")}
              </span>
            </InsetRow>
            {exchange.muted.map((id) => (
              <InsetRow key={id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-tabular text-[0.8125rem] text-[var(--text-primary)]">{id}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => void run("set_app_muted", { package: id, muted: false }, "ui.settingsSaved")}
                >
                  {t("exchange.unmute")}
                </Button>
              </InsetRow>
            ))}
          </>
        )}
      </InsetGroup>
    </section>
  );
}
