"use client";

import { useState } from "react";
import { BellOff, Check, Globe, Link2, MessageSquare, Send, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";

type SceneIndex = 0 | 1 | 2;

/**
 * Mirrors Desktop's real NotificationCard + inline reply + 1-tap shared links.
 * User-controlled 3-tab showcase (never hijacks what the visitor is reading).
 */
export function NotificationsLinksDemo() {
  const t = useTranslations("Home.daily.notifications");
  const [activeScene, setActiveScene] = useState<SceneIndex>(0);
  const [muted, setMuted] = useState(false);
  const [replySent, setReplySent] = useState(true);

  const tabs = [t("tabAlert"), t("tabReply"), t("tabLink")] as const;

  return (
    <div className="feature-visual-frame demo-multi-frame">
      {/* Clean 3-Part Module Switcher (user-paced, zero auto-yanking) */}
      <div className="demo-scene-tabs" role="tablist">
        {tabs.map((label, i) => {
          const idx = i as SceneIndex;
          const [numPart, ...rest] = label.split(" · ");
          const wordPart = rest.join(" · ");
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={activeScene === idx}
              className={activeScene === idx ? "demo-scene-tab active" : "demo-scene-tab"}
              onClick={() => setActiveScene(idx)}
            >
              <span className="demo-tab-head">
                <span className="demo-tab-num mono-data">{numPart}</span>
                {wordPart ? <span className="demo-tab-sep" aria-hidden="true"> · </span> : null}
                {wordPart ? <span className="demo-tab-word">{wordPart}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* Dedicated Single-Scene Viewport */}
      <div className="demo-scene-viewport">
        {/* Scene 0: Real NotificationCard + Interactive Per-App Mute */}
        <div className="demo-scene-pane" data-active={activeScene === 0} aria-hidden={activeScene !== 0}>
          <div className="demo-nl-card">
            <div className="demo-nl-card-top">
              <span className="demo-nl-sender">
                <span className="demo-nl-avatar" aria-hidden="true">
                  <MessageSquare size={14} strokeWidth={1.75} />
                </span>
                <span>{t("mockSender")}</span>
              </span>
              <button
                type="button"
                className={muted ? "demo-nl-mute-chip active" : "demo-nl-mute-chip"}
                aria-pressed={muted}
                tabIndex={activeScene === 0 ? 0 : -1}
                onClick={() => setMuted((v) => !v)}
              >
                <BellOff size={12} strokeWidth={1.75} aria-hidden="true" />
                <span>{t("mockMute")}</span>
              </button>
            </div>
            <p className="demo-nl-msg">{t("mockMessage")}</p>
            <div className="demo-nl-foot">
              <span className="status-led" aria-hidden="true" />
              <span>{t("mockAppMuted")}</span>
            </div>
          </div>
        </div>

        {/* Scene 1: Real Expanded Chat Thread + Inline Reply Composer */}
        <div className="demo-scene-pane" data-active={activeScene === 1} aria-hidden={activeScene !== 1}>
          <div className="demo-nl-reply-wrap">
            <div className="demo-nl-incoming-bubble">
              <MessageSquare size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
              <span>{t("mockMessage")}</span>
            </div>
            <div className="demo-nl-composer">
              <span className="demo-nl-typed-wrap">{t("mockReplyDraft")}</span>
              <button
                type="button"
                className="demo-nl-reply-btn"
                tabIndex={activeScene === 1 ? 0 : -1}
                onClick={() => setReplySent((v) => !v)}
              >
                {replySent ? (
                  <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <Send size={12} strokeWidth={2} aria-hidden="true" />
                )}
                <span>{t("mockReplyAction")}</span>
              </button>
            </div>
            <div className="demo-nl-sent" data-visible={replySent}>
              <Check size={12} strokeWidth={2.3} className="stage-icon-connected" aria-hidden="true" />
              <span>{t("mockDelivered")}</span>
            </div>
          </div>
        </div>

        {/* Scene 2: 1-Tap Android Share -> PC Browser */}
        <div className="demo-scene-pane" data-active={activeScene === 2} aria-hidden={activeScene !== 2}>
          <div className="demo-nl-link-flow">
            <div className="demo-nl-share-row">
              <span className="demo-nl-share-pill">
                <Share2 size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>{t("mockShareFrom")}</span>
              </span>
              <span className="demo-nl-beam" aria-hidden="true" />
              <span className="demo-nl-browser-badge">
                <Link2 size={13} strokeWidth={1.8} className="stage-icon-accent" aria-hidden="true" />
                <span className="mono-data">PC</span>
              </span>
            </div>

            <div className="demo-nl-browser">
              <div className="demo-nl-browser-bar">
                <Globe size={13} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
                <span className="mono-data">vaultlan.com/docs</span>
                <span className="demo-nl-opened-tag">{t("mockPageBadge")}</span>
              </div>
              <div className="demo-nl-browser-body">
                <div className="demo-nl-page-title">{t("mockPageTitle")}</div>
                <div className="demo-nl-page-lines" aria-hidden="true">
                  <span style={{ width: "86%" }} />
                  <span style={{ width: "64%" }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
