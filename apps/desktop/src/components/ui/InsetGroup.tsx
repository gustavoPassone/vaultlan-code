import type { HTMLAttributes, ReactNode } from "react";
import { HelpTooltip } from "./HelpTooltip";

export function SectionHeading({
  title,
  icon,
  helpText,
  action,
  className = "",
}: {
  title: string;
  icon?: ReactNode;
  helpText?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-2 flex items-center justify-between gap-3 px-0.5 ${className}`.trim()}>
      <div className="flex min-w-0 items-center gap-2">
        {icon && (
          <span aria-hidden="true" className="flex shrink-0 items-center justify-center text-[var(--accent-primary)]">
            {icon}
          </span>
        )}
        <h2 className="m-0 font-[var(--font-display)] text-[0.9375rem] font-semibold leading-tight tracking-[-0.03em] text-[var(--text-primary)]">
          {title}
        </h2>
        {helpText && <HelpTooltip text={helpText} />}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function InsetGroup({
  elevated = false,
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  elevated?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-bento-card=""
      className={`vault-group ${elevated ? "vault-group-elevated" : ""} ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}

export function InsetRow({
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={`vault-group-row ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
