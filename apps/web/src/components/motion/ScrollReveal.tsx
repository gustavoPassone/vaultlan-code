import type { ReactNode } from "react";

/**
 * Clean container wrapper — content renders immediately legible without
 * hiding sections behind repeated scroll fade-up reveals.
 */
export function ScrollReveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
  y?: number;
  delay?: number;
}) {
  return <div className={className || undefined}>{children}</div>;
}
