import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  elevated?: boolean;
  children: ReactNode;
}

export function Card({
  title,
  description,
  icon,
  action,
  elevated = false,
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <section
      data-bento-card=""
      className={`vault-card ${elevated ? "vault-card-elevated" : ""} ${className}`.trim()}
      {...rest}
    >
      {(title || description || action) && (
        <header className="mb-3.5 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            {icon && (
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]"
              >
                {icon}
              </span>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="m-0 font-[var(--font-display)] text-[0.96875rem] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-0.5 mb-0 text-[0.8125rem] leading-snug text-[var(--text-secondary)]">
                  {description}
                </p>
              )}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
