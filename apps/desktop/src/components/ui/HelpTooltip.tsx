import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

gsap.registerPlugin(useGSAP);

interface Coords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

export function HelpTooltip({ text }: { text: string }) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<Coords>({ top: 0, left: 0, placement: "top" });

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const popWidth = popoverRef.current?.offsetWidth ?? 240;
      const popHeight = popoverRef.current?.offsetHeight ?? 64;
      const margin = 10;
      const gap = 8;

      const placeAbove = rect.top >= popHeight + gap + margin;
      const top = placeAbove ? rect.top - popHeight - gap : rect.bottom + gap;
      const rawLeft = rect.left + rect.width / 2 - popWidth / 2;
      const left = Math.min(Math.max(margin, rawLeft), window.innerWidth - popWidth - margin);

      setCoords({ top, left, placement: placeAbove ? "top" : "bottom" });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, text]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useGSAP(
    () => {
      if (!open || !popoverRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          popoverRef.current,
          { opacity: 0, scale: 0.96, y: coords.placement === "top" ? 4 : -4 },
          { opacity: 1, scale: 1, y: 0, duration: 0.13, ease: "power3.out", clearProps: "transform" },
        );
      });
      return () => mm.revert();
    },
    { scope: popoverRef, dependencies: [open, coords.placement] },
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="vault-help-btn"
        aria-label={text}
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <span aria-hidden="true">?</span>
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            className="vault-tooltip-popover fixed"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transformOrigin: coords.placement === "top" ? "bottom center" : "top center",
            }}
          >
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}
