"use client";

import { usePathname } from "next/navigation";

const DOCS_ROUTE_RE = /^\/(?:en|pt|es)\/docs(?:\/|$)/;

/**
 * Quiet, static architectural grid background (zero continuous loops or scroll parallax).
 * Automatically adapts to Light & Dark mode tokens via CSS custom properties.
 */
export function AmbientSiteBackground() {
  const pathname = usePathname();
  if (DOCS_ROUTE_RE.test(pathname ?? "")) return null;

  return (
    <div className="ambient-site-bg" aria-hidden="true">
      <div className="ambient-bg-grid" />
      <div className="ambient-bg-wash" />
    </div>
  );
}
