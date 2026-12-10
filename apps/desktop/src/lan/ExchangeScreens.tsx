import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Bell, BellOff, Clipboard, Link2, MessageSquare, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorKey, type Snapshot } from "./api";

interface Notice {
  notifId: string;
  appPackage: string;
  appName: string;
  title: string;
  body: string;
  canReply: boolean;
  receivedAt: number;
}

interface Exchange {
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
      if (!active) { dispose(); return; }
      const snapshot = await invoke<Exchange>("get_exchange_state");
      if (active && !changed) setValue(snapshot);
    })().catch(() => { if (active && !changed) setValue(null); });
    return () => { active = false; dispose?.(); };
  }, []);
  return value;
}

function useExchangeCommand() {
  const [feedback, setFeedback] = useState<{ key: string; error: boolean }>();
  const [pending, setPending] = useState(false);
  async function run(command: string, args?: Record<string, unknown>, success?: string) {
    setPending(true);
    setFeedback(undefined);
    try {
      await invoke(command, args);
      if (success) setFeedback({ key: success, error: false });
      return true;
    } catch (error) {
      setFeedback({ key: errorKey(error), error: true });
      return false;
    } finally {
      setPending(false);
    }
  }
  return { feedback, pending, run };
}

function Feedback({ feedback }: { feedback?: { key: string; error: boolean } }) {
  const { t } = useTranslation();
  return <p className="lan-caption exchange-feedback" role={feedback?.error ? "alert" : "status"}>
    {feedback ? t(feedback.key) : ""}
  </p>;
}

export function ExchangeDashboard({ exchange, snapshot }: { exchange: Exchange | null; snapshot: Snapshot }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const { feedback, pending, run } = useExchangeCommand();
  const features = snapshot.deviceStatus?.features ?? [];
  return (
    <section className="lan-area lan-card exchange-tools" aria-label={t("exchange.quickActions")}>
      <h2>{t("exchange.quickActions")}</h2>
      <div className="exchange-actions">
        <button type="button" className="lan-button" disabled={pending || !exchange}
          onClick={() => void run("set_notification_focus", { paused: !exchange?.focusUntil })}>
          {exchange?.focusUntil ? <Bell size={16} strokeWidth={1.75} aria-hidden="true" /> : <BellOff size={16} strokeWidth={1.75} aria-hidden="true" />}
          {t(exchange?.focusUntil ? "exchange.resume" : "exchange.pause")}
        </button>
        <button type="button" className="lan-button" disabled={pending || !features.includes("clipboard")}
          onClick={() => void run("send_clipboard", undefined, "exchange.sent")}>
          <Clipboard size={16} strokeWidth={1.75} aria-hidden="true" /> {t("exchange.sendClipboard")}
        </button>
      </div>
      <form className="exchange-form" noValidate onSubmit={(event) => {
        event.preventDefault();
        if (!pending && features.includes("links") && url.trim()) {
          void run("send_link", { url: url.trim() }, "exchange.linkSent").then((sent) => { if (sent) setUrl(""); });
        }
      }}>
        <label htmlFor="send-phone-link">{t("exchange.openLink")}</label>
        <div className="exchange-input-row">
          <input id="send-phone-link" className="exchange-input" type="url" autoComplete="off" maxLength={2048}
            value={url} disabled={!features.includes("links") || pending} onChange={(event) => setUrl(event.currentTarget.value)} />
          <button className="lan-button" type="submit" disabled={pending || !url.trim() || !features.includes("links")}>
            <Link2 size={16} strokeWidth={1.75} aria-hidden="true" /> {t("exchange.sendLink")}
          </button>
        </div>
      </form>
      {snapshot.peer && !features.length && <p className="lan-caption">{t("exchange.updatePeer")}</p>}
      <Feedback feedback={feedback} />
    </section>
  );
}

export function NotificationHistory({ exchange, connected }: { exchange: Exchange | null; connected: boolean }) {
  const { t, i18n } = useTranslation();
  const [replyTo, setReplyTo] = useState<string>();
  const [draft, setDraft] = useState("");
  const { feedback, pending, run } = useExchangeCommand();
  const records = exchange?.notifications ?? [];
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" });
  return (
    <section className="lan-area exchange-history" aria-label={t("exchange.history")}>
      <div className="exchange-heading">
        <h2>{t("exchange.history")}</h2>
        <button className="lan-button" type="button" disabled={pending || !records.length}
          onClick={() => void run("clear_notification_history").then((cleared) => { if (cleared) setReplyTo(undefined); })}>
          {t("exchange.clear")}
        </button>
      </div>
      <Feedback feedback={feedback} />
      {records.length === 0 && <div className="lan-empty">
        <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
        <p>{t(connected ? "exchange.empty" : "exchange.disconnected")}</p>
      </div>}
      {records.length > 0 && <ul className="exchange-list">
        {records.map((notice) => (
          <li key={notice.notifId} className="lan-card exchange-record">
            <div className="exchange-heading">
              <p className="lan-caption">{notice.appName}</p>
              <time className="lan-caption lan-value" dateTime={new Date(notice.receivedAt).toISOString()}>{date.format(notice.receivedAt)}</time>
            </div>
            {notice.title && <h3>{notice.title}</h3>}
            {notice.body && <p className="exchange-body">{notice.body}</p>}
            <div className="exchange-actions">
              {notice.canReply && <button className="lan-button" type="button" disabled={pending}
                aria-expanded={replyTo === notice.notifId} onClick={() => {
                  setDraft("");
                  setReplyTo(replyTo === notice.notifId ? undefined : notice.notifId);
                }}>
                <MessageSquare size={16} strokeWidth={1.75} aria-hidden="true" /> {t("exchange.reply")}
              </button>}
              <button className="lan-button" type="button" disabled={pending}
                onClick={() => void run("act_on_notification", { id: notice.notifId, action: "DISMISS" })}>
                <X size={16} strokeWidth={1.75} aria-hidden="true" /> {t("exchange.dismiss")}
              </button>
              <button className="lan-button" type="button" disabled={pending || exchange?.muted.includes(notice.appPackage)}
                onClick={() => void run("set_app_muted", { package: notice.appPackage, muted: true }, "exchange.muted")}>
                <BellOff size={16} strokeWidth={1.75} aria-hidden="true" /> {t(exchange?.muted.includes(notice.appPackage) ? "exchange.mutedLabel" : "exchange.mute")}
              </button>
            </div>
            {replyTo === notice.notifId && <form className="exchange-form" onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim() && !pending) void run("act_on_notification", {
                id: notice.notifId, action: "REPLY", reply: draft.trim(),
              }, "exchange.replied").then((ok) => { if (ok) setReplyTo(undefined); });
            }}>
              <label htmlFor="notification-reply">{t("exchange.replyLabel")}</label>
              <div className="exchange-input-row">
                <input id="notification-reply" className="exchange-input" maxLength={1024} value={draft}
                  onChange={(event) => setDraft(event.currentTarget.value)} />
                <button className="lan-button primary" type="submit" disabled={pending || !draft.trim()}>{t("exchange.sendReply")}</button>
              </div>
            </form>}
          </li>
        ))}
      </ul>}
    </section>
  );
}

export function ExchangeSettings({ exchange }: { exchange: Exchange | null }) {
  const { t } = useTranslation();
  const { feedback, pending, run } = useExchangeCommand();
  return (
    <section className="lan-area lan-security exchange-settings" aria-label={t("exchange.clipboardPrivacy")}>
      <h2>{t("exchange.clipboardPrivacy")}</h2>
      <label className="exchange-toggle">
        <input type="checkbox" checked={exchange?.clipboardAuto ?? false} disabled={!exchange || pending}
          onChange={(event) => void run("set_clipboard_auto", { enabled: event.currentTarget.checked })} />
        {t("exchange.autoClipboard")}
      </label>
      <p className="lan-caption">{t("exchange.autoClipboardHint")}</p>
      {exchange && exchange.muted.length > 0 && <>
        <h3>{t("exchange.mutedApps")}</h3>
        <ul className="lan-peer-list">
          {exchange.muted.map((id) => <li key={id}>
            <span>{id}</span>
            <button className="lan-button" type="button" disabled={pending}
              onClick={() => void run("set_app_muted", { package: id, muted: false })}>{t("exchange.unmute")}</button>
          </li>)}
        </ul>
      </>}
      <Feedback feedback={feedback} />
    </section>
  );
}
