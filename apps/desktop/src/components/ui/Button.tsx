import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger-subtle";
export type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: "vault-btn-primary",
  secondary: "vault-btn-secondary",
  ghost: "vault-btn-ghost",
  "danger-subtle": "vault-btn-danger-subtle",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "vault-btn-sm",
  md: "",
  icon: "vault-btn-icon",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", type = "button", className = "", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`vault-btn ${variantClasses[variant]} ${sizeClasses[size]} ${className}`.trim()}
      {...props}
    />
  );
});
