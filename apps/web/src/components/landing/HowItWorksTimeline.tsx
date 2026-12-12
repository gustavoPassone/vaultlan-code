"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export type TimelineStep = {
  number: string;
  title: string;
  description: string;
};

export function HowItWorksTimeline({ steps }: { steps: TimelineStep[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = wrapRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const line = root.querySelector<SVGLineElement>("[data-timeline-line]");
        const cards = root.querySelectorAll<HTMLElement>("[data-timeline-step]");

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: root,
            start: "top 82%",
            once: true,
          },
        });

        if (line) {
          tl.fromTo(
            line,
            { strokeDashoffset: 1000 },
            { strokeDashoffset: 0, duration: 1.05, ease: "power3.out" },
            0,
          );
        }

        if (cards.length > 0) {
          tl.from(
            cards,
            {
              y: 22,
              opacity: 0,
              duration: 0.65,
              stagger: 0.12,
              ease: "power3.out",
              clearProps: "transform,opacity",
            },
            0.08,
          );
        }
      });

      return () => mm.revert();
    },
    { scope: wrapRef },
  );

  return (
    <div ref={wrapRef} className="timeline-wrap">
      <svg
        className="timeline-svg"
        viewBox="0 0 1000 2"
        preserveAspectRatio="none"
        aria-hidden
      >
        <line
          x1="0"
          y1="1"
          x2="1000"
          y2="1"
          stroke="var(--border-subtle)"
          strokeWidth="2"
        />
        <line
          data-timeline-line
          x1="0"
          y1="1"
          x2="1000"
          y2="1"
          stroke="var(--accent-primary)"
          strokeWidth="2"
          strokeDasharray="1000"
          strokeDashoffset="0"
        />
      </svg>

      <ol className="timeline-grid">
        {steps.map((step) => (
          <li key={step.number} className="timeline-step" data-timeline-step>
            <span className="timeline-badge" aria-hidden>
              {step.number}
            </span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
