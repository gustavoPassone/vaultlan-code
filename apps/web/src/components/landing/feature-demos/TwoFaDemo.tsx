"use client";

import { useRef, useState } from "react";
import { Check, Copy, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function TwoFaDemo() {
  const t = useTranslations("Home.daily.twoFa");
  const rootRef = useRef<HTMLDivElement>(null);
  const [copiedVisual, setCopiedVisual] = useState(false);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add(
        {
          all: "(min-width: 0px)",
          reduceMotion: "(prefers-reduced-motion: reduce)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          if (reduceMotion) {
            setCopiedVisual(true);
            gsap.set("[data-2fa-notif]", { autoAlpha: 1, y: 0, scale: 1 });
            gsap.set("[data-2fa-cursor], [data-2fa-ripple]", { autoAlpha: 0 });
            return;
          }

          const reset = () => {
            setCopiedVisual(false);
            gsap.set("[data-2fa-notif]", { autoAlpha: 0, y: -16, scale: 0.96 });
            gsap.set("[data-2fa-cursor]", { autoAlpha: 0, x: 42, y: 44, scale: 1 });
            gsap.set("[data-2fa-ripple]", { autoAlpha: 0, scale: 0.35 });
            gsap.set("[data-2fa-btn]", { scale: 1 });
            gsap.set("[data-2fa-safe]", { autoAlpha: 0.72, y: 0 });
          };

          reset();

          const tl = gsap.timeline({
            repeat: -1,
            repeatDelay: 0.55,
            paused: true,
            defaults: { ease: "power3.out" },
          });

          // 1. Notification arrives from phone
          tl.call(reset, undefined, 0);
          tl.to("[data-2fa-notif]", { autoAlpha: 1, y: 0, scale: 1, duration: 0.48, force3D: true }, 0.2);

          // 2. Vector mouse cursor enters card and glides directly onto the Copy button
          tl.to("[data-2fa-cursor]", { autoAlpha: 1, duration: 0.24 }, 0.95);
          tl.to(
            "[data-2fa-cursor]",
            { x: 0, y: 0, duration: 0.85, ease: "power2.inOut", force3D: true },
            1.02,
          );

          // 3. Cursor clicks the visual button (ripple + press + Copy -> Copied morph)
          tl.to("[data-2fa-cursor]", { scale: 0.88, duration: 0.1, ease: "power2.out" }, 1.98);
          tl.to("[data-2fa-btn]", { scale: 0.94, duration: 0.1, ease: "power2.out" }, 1.98);
          tl.fromTo(
            "[data-2fa-ripple]",
            { autoAlpha: 0.75, scale: 0.35 },
            { autoAlpha: 0, scale: 1.9, duration: 0.48, ease: "power2.out", immediateRender: false },
            2.02,
          );
          tl.call(() => setCopiedVisual(true), undefined, 2.06);
          tl.to("[data-2fa-cursor]", { scale: 1, duration: 0.16 }, 2.1);
          tl.to("[data-2fa-btn]", { scale: 1, duration: 0.2, ease: "back.out(1.8)" }, 2.1);
          tl.to("[data-2fa-safe]", { autoAlpha: 1, duration: 0.25 }, 2.1);

          // 4. Cursor glides away, hold copied confirmation, then clean exit
          tl.to("[data-2fa-cursor]", { x: 34, y: 36, autoAlpha: 0, duration: 0.45, ease: "power2.in" }, 2.85);
          tl.to("[data-2fa-notif]", { autoAlpha: 0, y: 10, scale: 0.97, duration: 0.36, ease: "power2.in" }, 4.55);

          ScrollTrigger.create({
            trigger: root,
            start: "top bottom",
            end: "bottom top",
            onEnter: () => tl.play(),
            onEnterBack: () => tl.play(),
            onLeave: () => tl.pause(),
            onLeaveBack: () => tl.pause(),
          });

          return () => tl.kill();
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <div ref={rootRef} className="feature-visual-frame demo-2fa-frame">
      <div className="demo-2fa-topbar">
        <span className="demo-2fa-source">
          <ShieldCheck size={16} strokeWidth={1.75} color="var(--accent-primary)" aria-hidden />
          {t("mockSource")}
        </span>
        <span className="mono-data demo-2fa-time">{t("mockTime")}</span>
      </div>

      <div className="demo-2fa-stage">
        <div className="demo-2fa-notif" data-2fa-notif>
          <div>
            <div className="demo-2fa-label">{t("mockLabel")}</div>
            <div className="mono-data demo-2fa-code">482 917</div>
          </div>

          {/* Purely visual button + relative cursor target (intentionally non-interactive) */}
          <div className="demo-2fa-action-anchor" aria-hidden>
            <span className="demo-2fa-ripple" data-2fa-ripple />
            <span
              className={copiedVisual ? "demo-2fa-fake-btn copied" : "demo-2fa-fake-btn"}
              data-2fa-btn
            >
              {copiedVisual ? (
                <Check size={14} strokeWidth={2.2} />
              ) : (
                <Copy size={14} strokeWidth={1.75} />
              )}
              <span>{copiedVisual ? t("mockCopied") : t("mockCopy")}</span>
            </span>

            {/* Animated vector mouse cursor */}
            <svg
              className="demo-2fa-cursor"
              data-2fa-cursor
              width="22"
              height="24"
              viewBox="0 0 22 24"
              fill="none"
            >
              <path
                d="M3.2 2.4L18.4 12.1L11.6 13.7L14.8 20.1L12.1 21.4L8.9 15L4.1 18.8L3.2 2.4Z"
                fill="#111317"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      </div>

      <p className="demo-2fa-safe" data-2fa-safe>
        <span className="status-led" aria-hidden />
        <span>{t("mockClipboardSafe")}</span>
      </p>
    </div>
  );
}
