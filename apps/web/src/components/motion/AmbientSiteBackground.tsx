"use client";

import { useRef } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const DOCS_ROUTE_RE = /^\/(?:en|pt|es)\/docs(?:\/|$)/;

export function AmbientSiteBackground() {
  const pathname = usePathname();
  const isDocsRoute = DOCS_ROUTE_RE.test(pathname ?? "");
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (isDocsRoute) return;
      const root = rootRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Gentle ambient drift on warm atmospheric light washes (GPU transform only)
        gsap.to("[data-bg-wash-a]", {
          xPercent: 4,
          yPercent: 3,
          duration: 18,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          force3D: true,
        });

        gsap.to("[data-bg-wash-b]", {
          xPercent: -4,
          yPercent: -3,
          duration: 22,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          force3D: true,
        });

        // Discreet LAN signal packets gliding strictly along existing 64px grid lines
        const hSpecs = [
          { sel: "[data-bg-pulse='h1']", duration: 7.4, delay: 0.4, reverse: false },
          { sel: "[data-bg-pulse='h2']", duration: 9.2, delay: 2.8, reverse: true },
          { sel: "[data-bg-pulse='h3']", duration: 8.1, delay: 5.1, reverse: false },
        ];

        hSpecs.forEach(({ sel, duration, delay, reverse }) => {
          const tl = gsap.timeline({ repeat: -1, repeatDelay: 2.2, delay });
          tl.fromTo(
            sel,
            { xPercent: reverse ? 64 : -64, opacity: 0 },
            {
              xPercent: reverse ? -64 : 64,
              opacity: 1,
              duration,
              ease: "none",
              force3D: true,
              keyframes: {
                "0%": { opacity: 0 },
                "14%": { opacity: 1 },
                "86%": { opacity: 1 },
                "100%": { opacity: 0 },
              },
            },
          );
        });

        const vSpecs = [
          { sel: "[data-bg-pulse='v1']", duration: 8.6, delay: 1.5, reverse: false },
          { sel: "[data-bg-pulse='v2']", duration: 9.8, delay: 3.9, reverse: true },
          { sel: "[data-bg-pulse='v3']", duration: 9.1, delay: 5.8, reverse: false },
        ];

        vSpecs.forEach(({ sel, duration, delay, reverse }) => {
          const tl = gsap.timeline({ repeat: -1, repeatDelay: 2.6, delay });
          tl.fromTo(
            sel,
            { yPercent: reverse ? 64 : -64, opacity: 0 },
            {
              yPercent: reverse ? -64 : 64,
              opacity: 1,
              duration,
              ease: "none",
              force3D: true,
              keyframes: {
                "0%": { opacity: 0 },
                "14%": { opacity: 1 },
                "86%": { opacity: 1 },
                "100%": { opacity: 0 },
              },
            },
          );
        });

        // Layered scroll parallax across full document scroll (pulses locked to grid layer)
        const scrollTl = gsap.timeline({
          scrollTrigger: {
            trigger: document.documentElement,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.9,
            invalidateOnRefresh: true,
          },
        });

        scrollTl
          .to("[data-bg-grid]", { y: -96, ease: "none", force3D: true }, 0)
          .to("[data-bg-washes]", { y: -168, ease: "none", force3D: true }, 0);
      });

      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [isDocsRoute] },
  );

  if (isDocsRoute) return null;

  return (
    <div ref={rootRef} className="ambient-site-bg" aria-hidden>
      {/* Layer 1: Precision 64px Architectural Grid + Pulses Riding Existing Grid Lines */}
      <div className="ambient-bg-grid" data-bg-grid>
        <div className="ambient-rail ambient-rail-h ambient-rail-h1">
          <span className="ambient-pulse ambient-pulse-h" data-bg-pulse="h1" />
        </div>
        <div className="ambient-rail ambient-rail-h ambient-rail-h2">
          <span className="ambient-pulse ambient-pulse-h" data-bg-pulse="h2" />
        </div>
        <div className="ambient-rail ambient-rail-h ambient-rail-h3">
          <span className="ambient-pulse ambient-pulse-h" data-bg-pulse="h3" />
        </div>
        <div className="ambient-rail ambient-rail-v ambient-rail-v1">
          <span className="ambient-pulse ambient-pulse-v" data-bg-pulse="v1" />
        </div>
        <div className="ambient-rail ambient-rail-v ambient-rail-v2">
          <span className="ambient-pulse ambient-pulse-v" data-bg-pulse="v2" />
        </div>
        <div className="ambient-rail ambient-rail-v ambient-rail-v3">
          <span className="ambient-pulse ambient-pulse-v" data-bg-pulse="v3" />
        </div>
      </div>

      {/* Layer 2: Restrained Warm Vault Signal Atmospheric Washes */}
      <div className="ambient-bg-washes" data-bg-washes>
        <div className="ambient-wash ambient-wash-a" data-bg-wash-a />
        <div className="ambient-wash ambient-wash-b" data-bg-wash-b />
      </div>
    </div>
  );
}
