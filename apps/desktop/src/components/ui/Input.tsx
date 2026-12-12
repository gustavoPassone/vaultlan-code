import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ChevronDown } from "lucide-react";
import {
  forwardRef,
  useId,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

gsap.registerPlugin(useGSAP);

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  leadingIcon?: ReactNode;
  trailing?: ReactNode;
  shakeKey?: number;
  monospace?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, leadingIcon, trailing, shakeKey = 0, monospace = false, id, className = "", ...props },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const wrapRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!shakeKey || !wrapRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          wrapRef.current,
          { x: 0 },
          {
            keyframes: [
              { x: -6, duration: 0.055 },
              { x: 6, duration: 0.055 },
              { x: -4, duration: 0.05 },
              { x: 4, duration: 0.05 },
              { x: 0, duration: 0.05 },
            ],
            ease: "power2.inOut",
            clearProps: "x",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: wrapRef, dependencies: [shakeKey] },
  );

  return (
    <div className={`grid gap-1.5 ${className}`.trim()}>
      {label && (
        <label htmlFor={fieldId} className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <div ref={wrapRef} className="vault-input-wrap" data-invalid={!!error}>
        {leadingIcon && (
          <span aria-hidden="true" className="pl-2.5 text-[var(--text-muted)]">
            {leadingIcon}
          </span>
        )}
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          className={`vault-input ${monospace ? "font-tabular" : ""}`.trim()}
          {...props}
        />
        {trailing && <div className="pr-1.5">{trailing}</div>}
      </div>
      {error && (
        <p role="alert" className="m-0 text-[0.78125rem] font-medium text-[var(--status-error)]">
          {error}
        </p>
      )}
    </div>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function Select({ label, id, className = "", children, ...props }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={`grid gap-1.5 ${className}`.trim()}>
      {label && (
        <label htmlFor={selectId} className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <select id={selectId} className="vault-select" {...props}>
          {children}
        </select>
        <ChevronDown
          size={15}
          strokeWidth={1.75}
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 text-[var(--text-secondary)]"
        />
      </div>
    </div>
  );
}
