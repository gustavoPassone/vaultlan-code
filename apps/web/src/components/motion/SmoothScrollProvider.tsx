import type { ReactNode } from "react";

/**
 * Preserves native OS/browser scrolling without scroll-jacking or continuous rAF loops.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
