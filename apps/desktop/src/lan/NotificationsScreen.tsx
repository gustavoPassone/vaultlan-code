import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  ExternalLink,
  MessageSquare,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, ConfirmModal, Input, useToast } from "../components/ui";
import { errorKey } from "./api";
import type { ConversationMessage, Exchange, Notice, TwoFaEntry } from "./ExchangeScreens";
import { parseSafeLinks } from "./linkify";

type NotificationFilter = "all" | "2fa" | `app:${string}`;

function formatCodeDisplay(code: string): string {
  if (code.length === 6) return `${code.slice(0, 3)} ${code.slice(3)}`;
  if (code.length === 8) return `${code.slice(0, 4)} ${code.slice(4)}`;
  return code;
}

function stableCardKey(notice: Notice): string {
  return `${notice.appPackage}::${notice.conversationKey || notice.notifId}`;
}

function getNoticeMessages(notice: Notice): ConversationMessage[] {
  if (notice.messages && notice.messages.length > 0) {
    return notice.messages;
  }
  if (notice.body) {
    return [
      {
        id: notice.notifId,
        sender: notice.title,
        text: notice.body,
        ts: notice.receivedAt,
        fromSelf: false,
      },
    ];
  }
  return [];
}

function AppIconAvatar({
  iconSrc,
  appName,
  size = "md",
}: {
  iconSrc?: string;
  appName: string;
  size?: "xs" | "sm" | "md";
}) {
  const [broken, setBroken] = useState(false);
  const initial = (appName.trim()[0] || "?").toUpperCase();
  const dimensions =
    size === "xs"
      ? "h-4 w-4 rounded-[5px] text-[0.55rem]"
      : size === "sm"
        ? "h-4 w-4 rounded-[4px] text-[0.625rem]"
        : "h-9 w-9 rounded-[10px] text-[0.8125rem]";

  if (iconSrc && !broken) {
    return (
      <img
        src={iconSrc}
        alt=""
        aria-hidden="true"
        onError={() => setBroken(true)}
        className={`${dimensions} shrink-0 border border-[var(--border-hairline)] bg-[var(--bg-elevated)] object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dimensions} inline-flex shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--accent-subtle)] font-bold text-[var(--accent-text)]`}
    >
      {initial}
    </span>
  );
}

function MessagingAvatar({
  thumbnailSrc,
  appIconSrc,
  appName,
}: {
  thumbnailSrc?: string;
  appIconSrc?: string;
  appName: string;
}) {
  const [broken, setBroken] = useState(false);
  if (thumbnailSrc && !broken) {
    return (
      <div className="relative h-[38px] w-[38px] shrink-0">
        <img
          src={thumbnailSrc}
          alt=""
          aria-hidden="true"
          onError={() => setBroken(true)}
          className="h-full w-full rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] object-cover"
        />
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center overflow-hidden rounded-[5px] bg-[var(--bg-surface)] ring-2 ring-[var(--bg-surface)]">
          <AppIconAvatar iconSrc={appIconSrc} appName={appName} size="xs" />
        </span>
      </div>
    );
  }

  return <AppIconAvatar iconSrc={appIconSrc} appName={appName} size="md" />;
}

function LinkifiedText({
  text,
  onOpenLink,
}: {
  text: string;
  onOpenLink: (href: string) => void;
}) {
  const { t } = useTranslation();
  const segments = useMemo(() => parseSafeLinks(text), [text]);

  return (
    <>
      {segments.map((segment, index) => {
        if (segment.type === "text") {
          return <span key={index}>{segment.value}</span>;
        }
        return (
          <button
            key={index}
            type="button"
            title={t("ui.openLinkTooltip")}
            onClick={(event) => {
              event.stopPropagation();
              onOpenLink(segment.href);
            }}
            className="inline-flex max-w-full cursor-pointer items-baseline gap-1 break-all border-0 bg-transparent p-0 text-left font-medium text-[var(--accent-text)] underline decoration-[var(--accent-border)] underline-offset-2 transition-colors duration-140 hover:text-[var(--accent-primary-hover)] hover:decoration-[var(--accent-primary)]"
          >
            <span>{segment.value}</span>
            <ExternalLink
              size={11}
              strokeWidth={1.85}
              aria-hidden="true"
              className="inline shrink-0 translate-y-[1px] opacity-80"
            />
          </button>
        );
      })}
    </>
  );
}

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
    <section aria-label={t("ui.twoFaActiveHeading")} className="flex w-full min-w-0 flex-col gap-2.5">
      {activeEntries.map((entry) => {
        const total = Math.max(1, entry.expiresAt - entry.receivedAt);
        const remainingMs = Math.max(0, entry.expiresAt - now);
        const fraction = Math.max(0, Math.min(1, remainingMs / total));
        const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
        const isCopied = copiedId === entry.id;

        return (
          <div
            key={entry.id}
            className="overflow-hidden rounded-[14px] border border-[var(--accent-border)] bg-[var(--bg-surface)]"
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

interface NotificationCardProps {
  notice: Notice;
  cardKey: string;
  iconSrc?: string;
  isMuted: boolean;
  expanded: boolean;
  isFresh: boolean;
  isDismissing: boolean;
  pending: boolean;
  focusReplyTick: number;
  timeFormat: Intl.DateTimeFormat;
  onToggleExpand: () => void;
  onQuickReplyOpen: () => void;
  onMute: () => void;
  onDismiss: () => void;
  onSendReply: (text: string) => Promise<boolean>;
  onOpenLink: (href: string) => void;
  registerCardRef: (el: HTMLElement | null) => void;
}

function NotificationCard({
  notice,
  iconSrc,
  isMuted,
  expanded,
  isFresh,
  isDismissing,
  pending,
  focusReplyTick,
  timeFormat,
  onToggleExpand,
  onQuickReplyOpen,
  onMute,
  onDismiss,
  onSendReply,
  onOpenLink,
  registerCardRef,
}: NotificationCardProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [replySent, setReplySent] = useState(false);
  const [thumbBroken, setThumbBroken] = useState(false);
  const replyInputRef = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const messages = useMemo(() => getNoticeMessages(notice), [notice]);
  const isMessaging = Boolean(notice.isMessaging || notice.canReply);
  const latestMessage = messages[messages.length - 1];

  useEffect(() => {
    if (expanded && focusReplyTick > 0) {
      const timer = window.setTimeout(() => {
        replyInputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [expanded, focusReplyTick]);

  useEffect(() => {
    if (expanded && isMessaging && threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [expanded, isMessaging, messages.length]);

  const handleHeaderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onToggleExpand();
    }
  };

  const handleReplySubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = draft.trim();
    if (!clean || sending || pending) return;
    setSending(true);
    const ok = await onSendReply(clean);
    setSending(false);
    if (ok) {
      setDraft("");
      setReplySent(true);
      window.setTimeout(() => setReplySent(false), 1200);
    }
  };

  const displayTitle = notice.title.trim();
  const showTitleLine =
    displayTitle.length > 0 &&
    (isMessaging || displayTitle.toLowerCase() !== notice.appName.trim().toLowerCase());

  const collapsedPreview = useMemo(() => {
    if (isMessaging && latestMessage) {
      if (latestMessage.fromSelf) {
        return { prefix: t("ui.you"), text: latestMessage.text };
      }
      const sameAsTitle =
        latestMessage.sender.trim().toLowerCase() === displayTitle.toLowerCase();
      return {
        prefix: !sameAsTitle && latestMessage.sender.trim() ? latestMessage.sender.trim() : "",
        text: latestMessage.text,
      };
    }
    return { prefix: "", text: notice.body || latestMessage?.text || "" };
  }, [isMessaging, latestMessage, displayTitle, notice.body, t]);

  const countLabel =
    messages.length === 1
      ? t("ui.messageSingular")
      : t("ui.messagesCount", { count: messages.length });

  return (
    <article
      ref={registerCardRef}
      data-fresh={isFresh ? "true" : undefined}
      data-dismissing={isDismissing ? "true" : undefined}
      data-expanded={expanded ? "true" : "false"}
      className="vault-notif-card group"
    >
      {/* Interactive Collapsed/Header Region */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${notice.appName}: ${displayTitle || collapsedPreview.text}`}
        onClick={onToggleExpand}
        onKeyDown={handleHeaderKeyDown}
        className="flex w-full min-w-0 cursor-pointer items-start gap-3 px-4 py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-inset"
      >
        {isMessaging ? (
          <MessagingAvatar
            thumbnailSrc={notice.thumbnail}
            appIconSrc={iconSrc}
            appName={notice.appName}
          />
        ) : (
          <AppIconAvatar iconSrc={iconSrc} appName={notice.appName} size="md" />
        )}

        <div className="min-w-0 flex-1">
          {/* Line 1: App · Time (+ Message Count Pill for Messaging) */}
          <div className="flex items-center gap-1.5 text-[0.75rem] leading-tight text-[var(--text-secondary)]">
            <span className="truncate font-medium">{notice.appName}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <time
              className="font-tabular shrink-0 text-[var(--text-muted)]"
              dateTime={new Date(notice.receivedAt).toISOString()}
            >
              {timeFormat.format(notice.receivedAt)}
            </time>
            {isMessaging && messages.length > 0 && (
              <span
                className={`font-tabular ml-1 inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold leading-none ${
                  messages.length >= 2
                    ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                    : "border-[var(--divider-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                }`}
              >
                {countLabel}
              </span>
            )}
          </div>

          {/* Line 2: Title / Contact or Group Name */}
          {showTitleLine && (
            <h3 className="mt-1 mb-0 truncate text-[0.9375rem] font-semibold leading-snug text-[var(--text-primary)]">
              {displayTitle}
            </h3>
          )}

          {/* Line 3 (Collapsed Preview Only): Clean 1-2 line preview */}
          {!expanded && collapsedPreview.text && (
            <p className="mt-1 mb-0 line-clamp-2 min-w-0 break-words [overflow-wrap:anywhere] text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]">
              {collapsedPreview.prefix && (
                <span className="mr-1 font-semibold text-[var(--text-primary)]">
                  {collapsedPreview.prefix}:
                </span>
              )}
              {collapsedPreview.text}
            </p>
          )}
        </div>

        {/* Right Side: Optional General Thumbnail + Hover Quick Actions + Chevron */}
        <div className="flex shrink-0 items-center gap-1.5">
          {!isMessaging && notice.thumbnail && !thumbBroken && !expanded && (
            <img
              src={notice.thumbnail}
              alt=""
              aria-hidden="true"
              onError={() => setThumbBroken(true)}
              className="mr-1 h-[52px] w-[52px] shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] object-cover"
            />
          )}

          <div className="flex items-center gap-0.5 opacity-0 transition-opacity duration-140 group-hover:opacity-100 group-focus-within:opacity-100">
            {isMessaging && notice.canReply && (
              <button
                type="button"
                disabled={pending}
                aria-label={t("exchange.reply")}
                title={t("exchange.reply")}
                onClick={(event) => {
                  event.stopPropagation();
                  onQuickReplyOpen();
                }}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-text)] disabled:cursor-default disabled:opacity-45"
              >
                <MessageSquare size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              disabled={pending || isMuted}
              aria-label={t(isMuted ? "exchange.mutedLabel" : "ui.muteAppTooltip")}
              title={t(isMuted ? "exchange.mutedLabel" : "ui.muteAppTooltip")}
              onClick={(event) => {
                event.stopPropagation();
                onMute();
              }}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-45"
            >
              <BellOff size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={pending || isDismissing}
              aria-label={t("ui.dismissTooltip")}
              title={t("ui.dismissTooltip")}
              onClick={(event) => {
                event.stopPropagation();
                onDismiss();
              }}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-[var(--text-muted)] transition-colors duration-140 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-default disabled:opacity-45"
            >
              <X size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            aria-label={t(expanded ? "ui.collapseNotification" : "ui.expandNotification")}
            title={t(expanded ? "ui.collapseNotification" : "ui.expandNotification")}
            onClick={(event) => {
              event.stopPropagation();
              onToggleExpand();
            }}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-transparent bg-[var(--bg-elevated)]/60 text-[var(--text-secondary)] transition-colors duration-140 hover:border-[var(--border-hairline)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <ChevronDown
              size={15}
              strokeWidth={1.85}
              aria-hidden="true"
              data-expanded={expanded ? "true" : "false"}
              className="vault-chevron"
            />
          </button>
        </div>
      </div>

      {/* Smooth Grid-Row Expandable Body */}
      <div className="vault-expand-grid" data-expanded={expanded ? "true" : "false"} aria-hidden={!expanded}>
        <div className="vault-expand-inner">
          {isMessaging ? (
            /* Layout B — Real Chat Thread */
            <div className="border-t border-[var(--divider-subtle)] px-4 pt-2.5 pb-3.5">
              <div
                ref={threadRef}
                className="vault-thread-scroll flex flex-col gap-2 pr-1"
              >
                {messages.map((msg) => {
                  const isSelf = Boolean(msg.fromSelf);
                  const senderLabel = isSelf
                    ? t("ui.you")
                    : msg.sender.trim() || displayTitle || notice.appName;
                  return (
                    <div
                      key={msg.id}
                      className={`max-w-[90%] rounded-[12px] border px-3 py-2 ${
                        isSelf
                          ? "self-end rounded-tr-[4px] border-[var(--accent-border)] bg-[var(--accent-subtle)]"
                          : "self-start rounded-tl-[4px] border-[var(--divider-subtle)] bg-[var(--bg-elevated)]"
                      }`}
                    >
                      <div className="mb-0.5 flex items-baseline justify-between gap-4">
                        <span
                          className={`truncate text-[0.75rem] font-semibold ${
                            isSelf ? "text-[var(--accent-text)]" : "text-[var(--text-primary)]"
                          }`}
                        >
                          {senderLabel}
                        </span>
                        {msg.ts > 0 && (
                          <time
                            className="font-tabular shrink-0 text-[0.6875rem] text-[var(--text-muted)]"
                            dateTime={new Date(msg.ts).toISOString()}
                          >
                            {timeFormat.format(msg.ts)}
                          </time>
                        )}
                      </div>
                      <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[0.84375rem] leading-relaxed text-[var(--text-primary)]">
                        <LinkifiedText text={msg.text} onOpenLink={onOpenLink} />
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Fixed Bottom Thread Footer */}
              <div className="mt-3 border-t border-[var(--divider-subtle)] pt-2.5">
                {notice.canReply && (
                  <form
                    onSubmit={(event) => void handleReplySubmit(event)}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <Input
                      ref={replyInputRef}
                      tabIndex={expanded ? 0 : -1}
                      aria-label={t("exchange.replyLabel")}
                      placeholder={t("ui.replyToPlaceholder", {
                        name: displayTitle || notice.appName,
                      })}
                      maxLength={1024}
                      value={draft}
                      className="flex-1"
                      onChange={(event) => setDraft(event.currentTarget.value)}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      type="submit"
                      tabIndex={expanded ? 0 : -1}
                      disabled={pending || sending || (!draft.trim() && !replySent)}
                      className="sm:h-[2.375rem] sm:px-3.5"
                    >
                      <span className="vault-copy-glyphs" data-copied={replySent ? "true" : "false"}>
                        <Send className="vault-copy-idle" size={13} strokeWidth={1.85} aria-hidden="true" />
                        <Check className="vault-copy-done !text-current" size={14} strokeWidth={2.2} aria-hidden="true" />
                      </span>
                      {replySent ? t("ui.replySentShort") : t("exchange.sendReply")}
                    </Button>
                  </form>
                )}

                <div className={`flex flex-wrap items-center justify-end gap-2 ${notice.canReply ? "mt-2" : ""}`}>
                  <Button
                    variant="ghost"
                    size="sm"
                    tabIndex={expanded ? 0 : -1}
                    disabled={pending || isMuted}
                    onClick={onMute}
                  >
                    <BellOff size={13} strokeWidth={1.75} aria-hidden="true" />
                    {isMuted ? t("exchange.mutedLabel") : t("ui.muteNamedApp", { app: notice.appName })}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    tabIndex={expanded ? 0 : -1}
                    disabled={pending || isDismissing}
                    onClick={onDismiss}
                  >
                    <X size={13} strokeWidth={1.75} aria-hidden="true" />
                    {t("exchange.dismiss")}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* Layout A — General Notification Expanded */
            <div className="border-t border-[var(--divider-subtle)] px-4 pt-3 pb-3.5">
              <div className="pl-0 sm:pl-12">
                {messages.length > 1 ? (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    {messages.map((msg) => (
                      <p
                        key={msg.id}
                        className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[0.84375rem] leading-relaxed text-[var(--text-primary)]"
                      >
                        <LinkifiedText text={msg.text} onOpenLink={onOpenLink} />
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[0.84375rem] leading-relaxed text-[var(--text-primary)]">
                    <LinkifiedText
                      text={notice.body || latestMessage?.text || ""}
                      onOpenLink={onOpenLink}
                    />
                  </p>
                )}

                {notice.thumbnail && !thumbBroken && (
                  <div className="mt-3">
                    <img
                      src={notice.thumbnail}
                      alt=""
                      onError={() => setThumbBroken(true)}
                      className="max-h-[210px] max-w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] object-contain"
                    />
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--divider-subtle)] pt-2.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    tabIndex={expanded ? 0 : -1}
                    disabled={pending || isMuted}
                    onClick={onMute}
                  >
                    <BellOff size={13} strokeWidth={1.75} aria-hidden="true" />
                    {isMuted ? t("exchange.mutedLabel") : t("ui.muteNamedApp", { app: notice.appName })}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    tabIndex={expanded ? 0 : -1}
                    disabled={pending || isDismissing}
                    onClick={onDismiss}
                  >
                    <X size={13} strokeWidth={1.75} aria-hidden="true" />
                    {t("exchange.dismiss")}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function NotificationHistory({
  exchange,
  connected,
}: {
  exchange: Exchange | null;
  connected: boolean;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const reduced = useReducedMotion();

  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());
  const [focusReplyFor, setFocusReplyFor] = useState<{ key: string; tick: number }>({
    key: "",
    tick: 0,
  });
  const [freshKeys, setFreshKeys] = useState<Set<string>>(() => new Set());
  const [dismissingKeys, setDismissingKeys] = useState<Set<string>>(() => new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, setPending] = useState(false);

  // Horizontal filter strip overflow state for clean subtle edge fades
  const stripRef = useRef<HTMLDivElement>(null);
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);

  // Track seen cards + DOM elements for live arrival GSAP animation
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const seenRecordsRef = useRef<Map<string, number> | null>(null);
  const freshTimersRef = useRef<Map<string, number>>(new Map());

  const records = useMemo(() => exchange?.notifications ?? [], [exchange?.notifications]);
  const twoFaEntries = useMemo(() => exchange?.twoFa ?? [], [exchange?.twoFa]);
  const appIcons = useMemo(() => exchange?.appIcons ?? {}, [exchange?.appIcons]);
  const timeFormat = useMemo(
    () => new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }),
    [i18n.resolvedLanguage],
  );

  const runCommand = useCallback(
    async (command: string, args?: Record<string, unknown>, successKey?: string) => {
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
    },
    [t, toast],
  );

  const openNotificationLink = useCallback(
    (href: string) => {
      void invoke("open_notification_url", { url: href }).catch((error) => {
        toast.error(t(errorKey(error)));
      });
    },
    [t, toast],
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

  // Update filter strip edge fades on scroll / resize / chip change
  const updateStripFades = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    setFadeLeft(el.scrollLeft > 4);
    setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateStripFades();
    const el = stripRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateStripFades);
    observer.observe(el);
    return () => observer.disconnect();
  }, [appChips.length, updateStripFades]);

  // Live arrival animation + 1.2s Vault Orange border highlight fade
  useEffect(() => {
    if (exchange === null) return;
    if (seenRecordsRef.current === null) {
      const initial = new Map<string, number>();
      for (const notice of records) {
        initial.set(stableCardKey(notice), notice.receivedAt);
      }
      seenRecordsRef.current = initial;
      return;
    }

    const prev = seenRecordsRef.current;
    const newlyArrived: string[] = [];
    const nextMap = new Map<string, number>();

    for (const notice of records) {
      const key = stableCardKey(notice);
      nextMap.set(key, notice.receivedAt);
      const previousTs = prev.get(key);
      const lastMsg = notice.messages?.[notice.messages.length - 1];
      const isOwnOptimistic = Boolean(lastMsg?.fromSelf);
      if ((previousTs === undefined || notice.receivedAt > previousTs) && !isOwnOptimistic) {
        newlyArrived.push(key);
      }
    }
    seenRecordsRef.current = nextMap;

    if (newlyArrived.length === 0) return;

    setFreshKeys((current) => {
      const next = new Set(current);
      for (const key of newlyArrived) next.add(key);
      return next;
    });

    for (const key of newlyArrived) {
      const existingTimer = freshTimersRef.current.get(key);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timer = window.setTimeout(() => {
        setFreshKeys((current) => {
          if (!current.has(key)) return current;
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        freshTimersRef.current.delete(key);
      }, 1200);
      freshTimersRef.current.set(key, timer);
    }

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const elements = newlyArrived
        .map((key) => cardRefs.current.get(key))
        .filter((el): el is HTMLElement => Boolean(el));
      if (elements.length > 0) {
        gsap.fromTo(
          elements,
          { y: -10, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.22,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
      }
    });
    return () => mm.revert();
  }, [exchange, records]);

  // Clean up fresh highlight timers on unmount
  useEffect(() => {
    const timers = freshTimersRef.current;
    return () => {
      for (const id of timers.values()) window.clearTimeout(id);
      timers.clear();
    };
  }, []);

  const totalCount = records.length + twoFaEntries.length;
  const visibleKeys = useMemo(() => filteredRecords.map(stableCardKey), [filteredRecords]);
  const anyExpanded = visibleKeys.some((key) => expandedKeys.has(key));

  const toggleExpand = (key: string) => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleAllVisible = () => {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (anyExpanded) {
        for (const key of visibleKeys) next.delete(key);
      } else {
        for (const key of visibleKeys) next.add(key);
      }
      return next;
    });
  };

  const handleDismiss = (notice: Notice, key: string) => {
    setDismissingKeys((current) => {
      const next = new Set(current);
      next.add(key);
      return next;
    });

    const delayMs = reduced ? 0 : 160;
    window.setTimeout(() => {
      void runCommand("act_on_notification", {
        id: notice.notifId,
        action: "DISMISS",
      }).then((ok) => {
        setDismissingKeys((current) => {
          if (!current.has(key)) return current;
          const next = new Set(current);
          next.delete(key);
          return next;
        });
        if (ok) {
          setExpandedKeys((current) => {
            if (!current.has(key)) return current;
            const next = new Set(current);
            next.delete(key);
            return next;
          });
        }
      });
    }, delayMs);
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      {/* Single-Line Scrollable Filter Strip + Right-Aligned Session Controls */}
      <div className="flex w-full min-w-0 items-center justify-between gap-3 border-b border-[var(--divider-subtle)] pb-3">
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div
            ref={stripRef}
            role="tablist"
            aria-label={t("sections.notifications.title")}
            onScroll={updateStripFades}
            onWheel={(event) => {
              const el = stripRef.current;
              if (!el || el.scrollWidth <= el.clientWidth) return;
              if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                event.preventDefault();
                el.scrollLeft += event.deltaY;
              }
            }}
            className="vault-filter-strip flex w-full min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectiveFilter === "all"}
              onClick={() => setFilter("all")}
              className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-medium transition-colors duration-140 ${
                effectiveFilter === "all"
                  ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                  : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>{t("ui.filterAll")}</span>
              {records.length > 0 && (
                <span key={`all-${records.length}`} className="vault-count-pop font-tabular text-[0.72rem] opacity-80">
                  {records.length}
                </span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={effectiveFilter === "2fa"}
              onClick={() => setFilter("2fa")}
              className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-medium transition-colors duration-140 ${
                effectiveFilter === "2fa"
                  ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                  : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <ShieldCheck size={13} strokeWidth={1.85} aria-hidden="true" />
              <span>{t("ui.filter2fa")}</span>
              {twoFaEntries.length > 0 && (
                <span
                  key={`2fa-${twoFaEntries.length}`}
                  className="vault-count-pop font-tabular rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 text-[0.6875rem] font-bold leading-none text-[var(--accent-foreground)]"
                >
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
                  className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[0.8125rem] font-medium transition-colors duration-140 ${
                    active
                      ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                      : "border-transparent bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <AppIconAvatar iconSrc={appIcons[chip.appPackage]} appName={chip.appName} size="sm" />
                  <span className="max-w-[8.5rem] truncate">{chip.appName}</span>
                  <span key={`${chip.appPackage}-${chip.count}`} className="vault-count-pop font-tabular text-[0.72rem] opacity-75">
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {fadeLeft && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 left-0 w-7 bg-gradient-to-r from-[var(--bg-canvas)] to-transparent"
            />
          )}
          {fadeRight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent"
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            key={`total-${totalCount}`}
            className="vault-count-pop font-tabular hidden text-[0.75rem] font-medium text-[var(--text-muted)] md:inline"
          >
            {t("ui.notificationsCount", { count: totalCount })}
          </span>

          {filteredRecords.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleAllVisible}
              title={t(anyExpanded ? "ui.collapseAll" : "ui.expandAll")}
            >
              {anyExpanded ? (
                <ChevronsDownUp size={14} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{t(anyExpanded ? "ui.collapseAll" : "ui.expandAll")}</span>
            </Button>
          )}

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

      {/* Dedicated Active 2FA Codes Strip (Always Expanded at Top) */}
      {(effectiveFilter === "all" || effectiveFilter === "2fa") && (
        <TwoFaStrip
          entries={twoFaEntries}
          pending={pending}
          onCopy={(entry) => void runCommand("copy_two_fa_code", { code: entry.code }, "ui.twoFaCopied")}
          onDismiss={(id) => void runCommand("dismiss_two_fa_code", { id })}
        />
      )}

      {/* Individual Separated Notification Cards (Android Notification Shade Inspired) */}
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
        <div className="flex w-full min-w-0 flex-col gap-2.5">
          {filteredRecords.map((notice) => {
            const key = stableCardKey(notice);
            const isMuted = exchange?.muted.includes(notice.appPackage) ?? false;
            return (
              <NotificationCard
                key={key}
                notice={notice}
                cardKey={key}
                iconSrc={appIcons[notice.appPackage]}
                isMuted={isMuted}
                expanded={expandedKeys.has(key)}
                isFresh={freshKeys.has(key)}
                isDismissing={dismissingKeys.has(key)}
                pending={pending}
                focusReplyTick={focusReplyFor.key === key ? focusReplyFor.tick : 0}
                timeFormat={timeFormat}
                onToggleExpand={() => toggleExpand(key)}
                onQuickReplyOpen={() => {
                  setExpandedKeys((current) => {
                    if (current.has(key)) return current;
                    const next = new Set(current);
                    next.add(key);
                    return next;
                  });
                  setFocusReplyFor((current) => ({ key, tick: current.tick + 1 }));
                }}
                onMute={() =>
                  void runCommand(
                    "set_app_muted",
                    { package: notice.appPackage, muted: true },
                    "exchange.muted",
                  )
                }
                onDismiss={() => handleDismiss(notice, key)}
                onSendReply={(text) =>
                  runCommand(
                    "act_on_notification",
                    { id: notice.notifId, action: "REPLY", reply: text },
                    "exchange.replied",
                  )
                }
                onOpenLink={openNotificationLink}
                registerCardRef={(el) => {
                  if (el) {
                    cardRefs.current.set(key, el);
                  } else {
                    cardRefs.current.delete(key);
                  }
                }}
              />
            );
          })}
        </div>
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
          void runCommand("clear_notification_history", undefined, "ui.clearedHistory").then(
            (cleared) => {
              if (cleared) {
                setExpandedKeys(new Set());
                setConfirmClear(false);
              }
            },
          );
        }}
      />
    </div>
  );
}
