import type { ReactNode } from "react";

export type BadgeVariant = "neutral" | "accent" | "connected" | "warning" | "danger";

const styles: Record<BadgeVariant, string> = {
  neutral: "border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]",
  accent: "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-text)]",
  connected:
    "border-[var(--status-connected-badge-border)] bg-[var(--status-connected-badge-bg)] text-[var(--status-connected-badge-text)]",
  warning: "border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)] text-[var(--status-warning)]",
  danger: "border-[var(--status-error-border)] bg-[var(--status-error-subtle)] text-[var(--status-error)]",
};

const dotColor: Record<BadgeVariant, string> = {
  neutral: "bg-[var(--text-muted)]",
  accent: "bg-[var(--accent-primary)]",
  connected: "bg-[var(--status-connected-badge-dot)]",
  warning: "bg-[var(--status-warning)]",
  danger: "bg-[var(--status-error)]",
};

export function Badge({
  variant = "neutral",
  dot = false,
  className = "",
  children,
}: {
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.75rem] font-semibold leading-5 ${styles[variant]} ${className}`.trim()}
    >
      {dot && <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor[variant]}`} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
