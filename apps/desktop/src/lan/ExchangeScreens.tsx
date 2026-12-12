import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Bell,
  BellOff,
  Clipboard,
  ExternalLink,
  Link2,
  MessageSquare,
  ShieldCheck,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, BreadcrumbPath, Button, Card, ConfirmModal, Input, Switch, useToast } from "../components/ui";
import { errorKey, type Snapshot } from "./api";
import type { ControlsState } from "./PhaseThree";

export interface Notice {
  notifId: string;
  appPackage: string;
  appName: string;
  title: string;
  body: string;
  canReply: boolean;
  receivedAt: number;
}

export interface Exchange {
  notifications: Notice[];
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

export function DeviceControlsCard({
  exchange,
  snapshot,
  controls,
}: {
  exchange: Exchange | null;
  snapshot: Snapshot;
  controls?: ControlsState;
}) {
  const { t, i18n } = useTranslation();
  const { pending, run } = useExchangeCommand();
  const features = snapshot.deviceStatus?.features ?? [];
  const inputSupported = features.includes("input");
  const clipboardSupported = features.includes("clipboard");
  const focusActive = !!exchange?.focusUntil;
  const focusTime = exchange?.focusUntil
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }).format(exchange.focusUntil)
    : null;

  return (
    <Card
      title={t("phase3.devices")}
      description={t("ui.deviceControlsSubtitle")}
      icon={<Sliders size={17} strokeWidth={1.75} />}
      aria-label={t("phase3.devices")}
    >
      <div className="grid divide-y divide-[var(--border-hairline)]">
        <div className="pb-3">
          <Switch
            id="allow-remote-control"
            checked={controls?.input ?? false}
            disabled={!controls || !inputSupported || pending}
            label={t("phase3.enableInput")}
            description={inputSupported ? t("phase3.inputHint") : t("exchange.updatePeer")}
            onChange={(enabled) =>
              void run(
                "remote_input_permission",
                { enabled },
                enabled ? "ui.remoteEnabled" : "ui.remoteDisabled",
              )
            }
          />
          <BreadcrumbPath
            className="mt-2"
            prefix={t("ui.remotePathPrefix")}
            segments={[t("sections.dashboard.title"), t("phase3.devices"), t("phase3.enableInput")]}
          />
        </div>

        <div className="py-3">
          <div className="flex items-start justify-between gap-3">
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
        </div>

        <div className="pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 text-[0.875rem] font-medium text-[var(--text-primary)]">
                {t("exchange.sendClipboard")}
              </p>
              <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                {t("exchange.autoClipboardHint")}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={pending || !clipboardSupported}
              onClick={() => void run("send_clipboard", undefined, "exchange.sent")}
            >
              <Clipboard size={14} strokeWidth={1.75} aria-hidden="true" />
              {t("exchange.sendClipboard")}
            </Button>
          </div>
          {snapshot.peer && !features.length && (
            <p className="mt-2 mb-0 text-[0.78125rem] text-[var(--status-warning)]">{t("exchange.updatePeer")}</p>
          )}
        </div>
      </div>
    </Card>
  );
}

export function SendLinkCard({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string>();
  const [shakeKey, setShakeKey] = useState(0);
  const { pending, run } = useExchangeCommand();
  const linksSupported = snapshot.deviceStatus?.features?.includes("links") ?? false;

  async function handleSubmit(event: React.FormEvent) {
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
    <Card
      title={t("exchange.openLink")}
      description={t("ui.sendLinkHint")}
      icon={<Link2 size={17} strokeWidth={1.75} />}
      aria-label={t("exchange.openLink")}
    >
      <form className="grid gap-3" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <Input
            id="send-phone-link"
            type="url"
            autoComplete="off"
            maxLength={2048}
            value={url}
            disabled={!linksSupported || pending}
            placeholder={t("ui.sendLinkPlaceholder")}
            aria-label={t("exchange.openLink")}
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
    </Card>
  );
}

export function NotificationHistory({ exchange, connected }: { exchange: Exchange | null; connected: boolean }) {
  const { t, i18n } = useTranslation();
  const [replyTo, setReplyTo] = useState<string>();
  const [draft, setDraft] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const { pending, run } = useExchangeCommand();
  const records = exchange?.notifications ?? [];
  const timeFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" });

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-connected-border)] bg-[var(--status-connected-subtle)] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 text-[0.8125rem] font-medium text-[var(--text-primary)]">
          <ShieldCheck size={16} strokeWidth={1.75} className="shrink-0 text-[var(--status-connected)]" aria-hidden="true" />
          <span>{t("ui.privacy2faBanner")}</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{t("ui.notificationsCount", { count: records.length })}</Badge>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending || !records.length}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
            {t("exchange.clear")}
          </Button>
        </div>
      </div>

      {records.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-2.5 py-8 text-center">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            >
              <Bell size={20} strokeWidth={1.75} />
            </span>
            <p className="m-0 max-w-md text-[0.875rem] text-[var(--text-secondary)]">
              {t(connected ? "exchange.empty" : "exchange.disconnected")}
            </p>
          </div>
        </Card>
      ) : (
        <ul className="grid list-none gap-3 p-0">
          {records.map((notice) => {
            const isMuted = exchange?.muted.includes(notice.appPackage) ?? false;
            return (
              <li key={notice.notifId}>
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="neutral">{notice.appName}</Badge>
                    <time
                      className="font-tabular text-[0.75rem] text-[var(--text-muted)]"
                      dateTime={new Date(notice.receivedAt).toISOString()}
                    >
                      {timeFormat.format(notice.receivedAt)}
                    </time>
                  </div>
                  {notice.title && (
                    <h3 className="mt-2.5 mb-0 font-[var(--font-display)] text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                      {notice.title}
                    </h3>
                  )}
                  {notice.body && (
                    <p className="mt-1 mb-0 whitespace-pre-wrap text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]">
                      {notice.body}
                    </p>
                  )}

                  <div className="mt-3.5 flex flex-wrap items-center gap-2">
                    {notice.canReply && (
                      <Button
                        variant={replyTo === notice.notifId ? "primary" : "secondary"}
                        size="sm"
                        disabled={pending}
                        aria-expanded={replyTo === notice.notifId}
                        onClick={() => {
                          setDraft("");
                          setReplyTo(replyTo === notice.notifId ? undefined : notice.notifId);
                        }}
                      >
                        <MessageSquare size={14} strokeWidth={1.75} aria-hidden="true" />
                        {t("exchange.reply")}
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => void run("act_on_notification", { id: notice.notifId, action: "DISMISS" })}
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden="true" />
                      {t("exchange.dismiss")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending || isMuted}
                      onClick={() =>
                        void run("set_app_muted", { package: notice.appPackage, muted: true }, "exchange.muted")
                      }
                    >
                      <BellOff size={14} strokeWidth={1.75} aria-hidden="true" />
                      {t(isMuted ? "exchange.mutedLabel" : "exchange.mute")}
                    </Button>
                  </div>

                  {replyTo === notice.notifId && (
                    <form
                      className="mt-3 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3 sm:flex-row sm:items-end"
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
                      <Input
                        label={t("exchange.replyLabel")}
                        maxLength={1024}
                        value={draft}
                        className="flex-1"
                        onChange={(event) => setDraft(event.currentTarget.value)}
                      />
                      <Button variant="primary" type="submit" disabled={pending || !draft.trim()}>
                        {t("exchange.sendReply")}
                      </Button>
                    </form>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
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
    <Card
      title={t("exchange.clipboardPrivacy")}
      description={t("ui.settingsClipboardSubtitle")}
      icon={<Clipboard size={17} strokeWidth={1.75} />}
      aria-label={t("exchange.clipboardPrivacy")}
    >
      <Switch
        checked={exchange?.clipboardAuto ?? false}
        disabled={!exchange || pending}
        label={t("exchange.autoClipboard")}
        description={t("exchange.autoClipboardHint")}
        onChange={(enabled) => void run("set_clipboard_auto", { enabled }, "ui.settingsSaved")}
      />

      {exchange && exchange.muted.length > 0 && (
        <div className="mt-4 border-t border-[var(--border-hairline)] pt-3.5">
          <h3 className="m-0 mb-2 text-[0.8125rem] font-semibold text-[var(--text-secondary)]">
            {t("exchange.mutedApps")}
          </h3>
          <ul className="grid list-none gap-2 p-0">
            {exchange.muted.map((id) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
              >
                <span className="font-tabular text-[0.8125rem] text-[var(--text-primary)]">{id}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  onClick={() => void run("set_app_muted", { package: id, muted: false }, "ui.settingsSaved")}
                >
                  {t("exchange.unmute")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
