import Link from "next/link";
import type { ReactNode } from "react";

export type VaultButtonVariant = "primary" | "secondary" | "ghost";
export type VaultButtonSize = "sm" | "md" | "lg";

type BaseProps = {
  variant?: VaultButtonVariant;
  size?: VaultButtonSize;
  className?: string;
  children: ReactNode;
};

type LinkProps = BaseProps & {
  href: string;
  external?: boolean;
  onClick?: undefined;
  type?: undefined;
  disabled?: undefined;
};

type ActionButtonProps = BaseProps & {
  href?: undefined;
  external?: undefined;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
};

export type VaultButtonProps = LinkProps | ActionButtonProps;

export function VaultButton({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  ...rest
}: VaultButtonProps) {
  const classes = [
    "vault-btn",
    variant === "primary" ? "vault-btn-primary" : variant === "ghost" ? "vault-btn-ghost" : "",
    size === "sm" ? "vault-btn-sm" : size === "lg" ? "vault-btn-lg" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if ("href" in rest && rest.href) {
    if (rest.external) {
      return (
        <a className={classes} href={rest.href} rel="noopener noreferrer">
          {children}
        </a>
      );
    }
    return (
      <Link className={classes} href={rest.href}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type={rest.type ?? "button"}
      disabled={rest.disabled}
      onClick={rest.onClick}
      className={classes}
    >
      {children}
    </button>
  );
}
