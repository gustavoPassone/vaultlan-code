"use client";

import { useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function ScrollReveal({
  children,
  className = "",
  stagger = 0.08,
  y = 20,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  y?: number;
  delay?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = root.querySelectorAll<HTMLElement>("[data-reveal-item]");
        const targets = items.length > 0 ? items : [root];

        gsap.from(targets, {
          y,
          opacity: 0,
          duration: 0.65,
          delay,
          ease: "power3.out",
          stagger: items.length > 0 ? stagger : 0,
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: root,
            start: "top 86%",
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
