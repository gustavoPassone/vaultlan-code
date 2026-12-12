import { ChevronRight } from "lucide-react";
import { Fragment } from "react";

export function BreadcrumbPath({
  prefix,
  segments,
  className = "",
}: {
  prefix?: string;
  segments: string[];
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[0.78125rem] ${className}`.trim()}
    >
      {prefix && (
        <span className="mr-1 rounded bg-[var(--accent-subtle)] px-1.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
          {prefix}
        </span>
      )}
      {segments.map((segment, index) => {
        const last = index === segments.length - 1;
        return (
          <Fragment key={`${segment}-${index}`}>
            {index > 0 && (
              <ChevronRight size={13} strokeWidth={2} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            )}
            <span className={last ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}>
              {segment}
            </span>
          </Fragment>
        );
      })}
    </div>
  );
}
