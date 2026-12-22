"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useInViewport, useReducedMotionPref } from "@/components/motion/useShowcaseLifecycle";

/**
 * Mirrors Desktop's real TwoFaStrip (NotificationsScreen.tsx) — clean, interactive,
 * zero flying fake mouse cursors or endless fade loops.
 */
export function TwoFaDemo() {
  const t = useTranslations("Home.daily.twoFa");
  const rootRef = useRef<HTMLDivElement>(null);
  const resetTimerRef = useRef<number | undefined>(undefined);
  const previewRanRef = useRef(false);

  const reducedMotion = useReducedMotionPref();
  const { hasEntered } = useInViewport(rootRef, { threshold: 0.2 });

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== undefined) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  // Subtle single-pass copy state preview once scrolled into view (never loops)
  useEffect(() => {
    if (!hasEntered || previewRanRef.current || reducedMotion) return;
    previewRanRef.current = true;
    const t1 = window.setTimeout(() => setCopied(true), 1200);
    const t2 = window.setTimeout(() => setCopied(false), 3200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [hasEntered, reducedMotion]);

  const handleCopy = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText("482917").catch(() => {});
    }
    setCopied(true);
    if (resetTimerRef.current !== undefined) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
  }, []);

  return (
    <div ref={rootRef} className="feature-visual-frame demo-2fa-frame">
      <div className="demo-2fa-topbar">
        <span className="demo-2fa-source">
          <ShieldCheck size={15} strokeWidth={1.75} className="stage-icon-accent" aria-hidden="true" />
          {t("mockSource")}
        </span>
        <span className="mono-data demo-2fa-time">{t("mockTime")}</span>
      </div>

      {/* Real TwoFaStrip layout: icon well + spaced code + tactile Copy -> Check button + bottom 3px hairline */}
      <div className="demo-2fa-strip">
        <div className="demo-2fa-strip-body">
          <div className="demo-2fa-strip-left">
            <span className="demo-2fa-icon-well" aria-hidden="true">
              <ShieldCheck size={18} strokeWidth={1.75} />
            </span>
            <div>
              <div className="demo-2fa-label">{t("mockLabel")}</div>
              <div className="mono-data demo-2fa-code">482 917</div>
            </div>
          </div>

          <button
            type="button"
            className={copied ? "demo-2fa-btn copied" : "demo-2fa-btn"}
            onClick={handleCopy}
          >
            {copied ? (
              <Check size={14} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{copied ? t("mockCopied") : t("mockCopy")}</span>
          </button>
        </div>

        <div className="demo-2fa-countdown" aria-hidden="true">
          <span
            className="demo-2fa-countdown-fill"
            style={{ transform: `scaleX(${copied ? 0.62 : 0.84})` }}
          />
        </div>
      </div>

      <p className="demo-2fa-safe">
        <span className="status-led" aria-hidden="true" />
        <span>{t("mockClipboardSafe")}</span>
      </p>
    </div>
  );
}
