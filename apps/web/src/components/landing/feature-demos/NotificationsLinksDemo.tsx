"use client";

import { useCallback, useRef, useState } from "react";
import { BellOff, Check, Globe, Link2, MessageSquare, Send, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

type SceneIndex = 0 | 1 | 2;

export function NotificationsLinksDemo() {
  const t = useTranslations("Home.daily.notifications");
  const rootRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const typedRef = useRef<HTMLSpanElement>(null);
  const reducedMotionRef = useRef(false);
  const [activeScene, setActiveScene] = useState<SceneIndex>(0);

  const replyDraft = t("mockReplyDraft");

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const writeDraft = (ratio: number) => {
        if (!typedRef.current) return;
        const count = Math.round(ratio * replyDraft.length);
        typedRef.current.textContent = replyDraft.slice(0, count);
      };

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          reducedMotionRef.current = reduceMotion;

          gsap.set("[data-nl-scene]", { autoAlpha: 0, y: 10 });
          gsap.set("[data-nl-tab-fill]", { scaleX: 0, transformOrigin: "left center" });
          gsap.set("[data-nl-alert-card]", { autoAlpha: 0, y: -14, scale: 0.97 });
          gsap.set("[data-nl-mute-chip]", { scale: 1 });
          gsap.set("[data-nl-sent-bubble]", { autoAlpha: 0, y: 10, scale: 0.96 });
          gsap.set("[data-nl-link-pulse]", { autoAlpha: 0, xPercent: -65 });
          gsap.set("[data-nl-browser-card]", { autoAlpha: 0, y: 10, scale: 0.97 });
          writeDraft(0);

          const typeProxy = { r: 0 };
          const sceneDur = 3.8;

          const tl = gsap.timeline({
            repeat: reduceMotion ? 0 : -1,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // ---- SCENE 0: Incoming Notification + Per-App Mute Control ----
          tl.addLabel("s0", 0);
          tl.call(() => setActiveScene(0), undefined, "s0");
          tl.set("[data-nl-tab-fill]", { scaleX: 0 }, "s0");
          tl.set("[data-nl-scene]", { autoAlpha: 0, y: 10 }, "s0");
          tl.fromTo("[data-nl-tab-fill='0']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "s0");
          tl.to("[data-nl-scene='0']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "s0+=0.05");
          tl.fromTo(
            "[data-nl-alert-card]",
            { autoAlpha: 0, y: -14, scale: 0.97 },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, force3D: true, immediateRender: false },
            "s0+=0.2",
          );
          tl.to("[data-nl-mute-chip]", { scale: 1.05, duration: 0.22, ease: "power2.out" }, "s0+=1.6");
          tl.to("[data-nl-mute-chip]", { scale: 1, duration: 0.22 }, "s0+=1.85");
          tl.addLabel("s0Peak", "s0+=2.0");
          tl.to("[data-nl-scene='0']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "s0+=3.45");

          // ---- SCENE 1: Quick Reply Directly from PC ----
          const s1 = sceneDur;
          tl.addLabel("s1", s1);
          tl.call(() => {
            setActiveScene(1);
            typeProxy.r = 0;
            writeDraft(0);
          }, undefined, "s1");
          tl.set("[data-nl-tab-fill]", { scaleX: 0 }, "s1");
          tl.set("[data-nl-tab-fill='0']", { scaleX: 1 }, "s1");
          tl.set("[data-nl-sent-bubble]", { autoAlpha: 0, y: 10, scale: 0.96 }, "s1");
          tl.fromTo("[data-nl-tab-fill='1']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "s1");
          tl.to("[data-nl-scene='1']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "s1+=0.05");
          tl.fromTo(
            typeProxy,
            { r: 0 },
            {
              r: 1,
              duration: 1.35,
              ease: "none",
              immediateRender: false,
              onUpdate: () => writeDraft(typeProxy.r),
            },
            "s1+=0.35",
          );
          tl.to("[data-nl-reply-btn]", { scale: 0.94, duration: 0.1, ease: "power2.out" }, "s1+=1.85");
          tl.to("[data-nl-reply-btn]", { scale: 1, duration: 0.16 }, "s1+=1.96");
          tl.to("[data-nl-sent-bubble]", { autoAlpha: 1, y: 0, scale: 1, duration: 0.36, force3D: true }, "s1+=2.02");
          tl.addLabel("s1Peak", "s1+=2.45");
          tl.to("[data-nl-scene='1']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "s1+=3.45");

          // ---- SCENE 2: 1-Tap Shared Link from Android Opens in PC Browser ----
          const s2 = sceneDur * 2;
          tl.addLabel("s2", s2);
          tl.call(() => setActiveScene(2), undefined, "s2");
          tl.set("[data-nl-tab-fill]", { scaleX: 0 }, "s2");
          tl.set("[data-nl-tab-fill='0'], [data-nl-tab-fill='1']", { scaleX: 1 }, "s2");
          tl.set("[data-nl-browser-card]", { autoAlpha: 0, y: 10, scale: 0.97 }, "s2");
          tl.fromTo("[data-nl-tab-fill='2']", { scaleX: 0 }, { scaleX: 1, duration: sceneDur, ease: "none" }, "s2");
          tl.to("[data-nl-scene='2']", { autoAlpha: 1, y: 0, duration: 0.34, force3D: true }, "s2+=0.05");
          tl.to("[data-nl-share-pill]", { scale: 0.95, duration: 0.11 }, "s2+=0.42");
          tl.to("[data-nl-share-pill]", { scale: 1, duration: 0.16 }, "s2+=0.54");
          tl.fromTo(
            "[data-nl-link-pulse]",
            { autoAlpha: 0, xPercent: -65 },
            { autoAlpha: 1, xPercent: 65, duration: 0.6, ease: "power2.inOut", immediateRender: false },
            "s2+=0.6",
          );
          tl.set("[data-nl-link-pulse]", { autoAlpha: 0 }, "s2+=1.22");
          tl.to("[data-nl-browser-card]", { autoAlpha: 1, y: 0, scale: 1, duration: 0.38, force3D: true }, "s2+=1.02");
          tl.addLabel("s2Peak", "s2+=1.6");
          tl.to("[data-nl-scene='2']", { autoAlpha: 0, y: -8, duration: 0.28, ease: "power2.in" }, "s2+=3.45");

          tlRef.current = tl;

          if (reduceMotion) {
            tl.seek("s0Peak");
            tl.pause();
          } else {
            ScrollTrigger.create({
              trigger: root,
              start: "top bottom",
              end: "bottom top",
              onEnter: () => tl.play(),
              onEnterBack: () => tl.play(),
              onLeave: () => tl.pause(),
              onLeaveBack: () => tl.pause(),
            });
          }

          return () => {
            tl.kill();
            tlRef.current = null;
          };
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [replyDraft] },
  );

  const handleTabClick = useCallback(
    (index: SceneIndex) => {
      const tl = tlRef.current;
      setActiveScene(index);
      if (!tl) return;
      if (reducedMotionRef.current) {
        tl.seek(`s${index}Peak`);
        tl.pause();
        if (index === 1 && typedRef.current) typedRef.current.textContent = replyDraft;
      } else {
        tl.seek(`s${index}`);
        if (index === 1 && typedRef.current) typedRef.current.textContent = "";
        tl.play();
      }
    },
    [replyDraft],
  );

  const tabs = [t("tabAlert"), t("tabReply"), t("tabLink")] as const;

  return (
    <div ref={rootRef} className="feature-visual-frame demo-multi-frame">
      {/* Clean 3-Part Module Switcher */}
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
              onClick={() => handleTabClick(idx)}
            >
              <span className="demo-tab-head">
                <span className="demo-tab-num mono-data">{numPart}</span>
                {wordPart ? <span className="demo-tab-sep" aria-hidden> · </span> : null}
                {wordPart ? <span className="demo-tab-word">{wordPart}</span> : null}
              </span>
              <span className="demo-scene-track" aria-hidden>
                <span className="demo-scene-fill" data-nl-tab-fill={idx} />
              </span>
            </button>
          );
        })}
      </div>

      {/* Dedicated Single-Scene Viewport (Zero Clutter) */}
      <div className="demo-scene-viewport">
        {/* Scene 0: Notification Arrival + Mute Per App */}
        <div className="demo-scene-pane" data-nl-scene="0" aria-hidden={activeScene !== 0}>
          <div className="demo-nl-card" data-nl-alert-card>
            <div className="demo-nl-card-top">
              <span className="demo-nl-sender">
                <MessageSquare size={15} strokeWidth={1.75} color="var(--accent-primary)" />
                <span>{t("mockSender")}</span>
              </span>
              <span className="demo-nl-mute-chip" data-nl-mute-chip>
                <BellOff size={12} strokeWidth={1.75} />
                <span>{t("mockMute")}</span>
              </span>
            </div>
            <p className="demo-nl-msg">{t("mockMessage")}</p>
            <div className="demo-nl-foot">
              <span className="status-led" />
              <span>{t("mockAppMuted")}</span>
            </div>
          </div>
        </div>

        {/* Scene 1: Live Typed Reply & Sent Bubble */}
        <div className="demo-scene-pane" data-nl-scene="1" aria-hidden={activeScene !== 1}>
          <div className="demo-nl-reply-wrap">
            <div className="demo-nl-incoming-mini">
              <MessageSquare size={13} strokeWidth={1.75} color="var(--accent-primary)" />
              <span>{t("mockMessage")}</span>
            </div>
            <div className="demo-nl-composer">
              <span className="demo-nl-typed-wrap">
                <span ref={typedRef}>{replyDraft}</span>
                <span className="demo-typing-caret" aria-hidden />
              </span>
              <span className="demo-nl-reply-btn" data-nl-reply-btn>
                <Send size={12} strokeWidth={2} />
                <span>{t("mockReplyAction")}</span>
              </span>
            </div>
            <div className="demo-nl-sent" data-nl-sent-bubble>
              <Check size={13} strokeWidth={2.4} color="var(--status-connected)" />
              <span>{t("mockDelivered")}</span>
            </div>
          </div>
        </div>

        {/* Scene 2: 1-Tap Android Share -> PC Browser Opens */}
        <div className="demo-scene-pane" data-nl-scene="2" aria-hidden={activeScene !== 2}>
          <div className="demo-nl-link-flow">
            <div className="demo-nl-share-row">
              <span className="demo-nl-share-pill" data-nl-share-pill>
                <Share2 size={13} strokeWidth={1.8} />
                <span>{t("mockShareFrom")}</span>
              </span>
              <span className="demo-nl-beam">
                <span className="demo-nl-beam-pulse" data-nl-link-pulse />
              </span>
              <span className="demo-nl-browser-badge">
                <Link2 size={13} strokeWidth={1.8} color="var(--accent-primary)" />
                <span className="mono-data">PC</span>
              </span>
            </div>

            <div className="demo-nl-browser" data-nl-browser-card>
              <div className="demo-nl-browser-bar">
                <Globe size={13} strokeWidth={1.75} color="var(--accent-primary)" />
                <span className="mono-data">vaultlan.com/docs</span>
                <span className="demo-nl-opened-tag">{t("mockPageBadge")}</span>
              </div>
              <div className="demo-nl-browser-body">
                <div className="demo-nl-page-title">{t("mockPageTitle")}</div>
                <div className="demo-nl-page-lines" aria-hidden>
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
