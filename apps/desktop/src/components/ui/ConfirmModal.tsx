import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { AlertTriangle, ShieldAlert, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "./Button";

gsap.registerPlugin(useGSAP);

export function Modal({
  open,
  title,
  description,
  icon,
  onClose,
  dismissible = true,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  icon?: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !dismissible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismissible, onClose]);

  useGSAP(
    () => {
      if (!open || !rootRef.current || !panelRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(rootRef.current, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "power2.out" });
        gsap.fromTo(
          panelRef.current,
          { opacity: 0, scale: 0.96, y: 6 },
          { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: "power3.out", clearProps: "transform" },
        );
      });
      return () => mm.revert();
    },
    { scope: rootRef, dependencies: [open] },
  );

  if (!open) return null;

  return createPortal(
    <div
      ref={rootRef}
      className="vault-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (dismissible && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="vault-modal-panel"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
            <div>
              <h2
                id={titleId}
                className="m-0 font-[var(--font-display)] text-[1.0625rem] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
              >
                {title}
              </h2>
              {description && (
                <p className="mt-1.5 mb-0 text-[0.84375rem] leading-relaxed text-[var(--text-secondary)]">
                  {description}
                </p>
              )}
            </div>
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("ui.close")}
              className="vault-btn vault-btn-ghost vault-btn-icon -mr-1.5 -mt-1.5 shrink-0"
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "primary",
  pending = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  pending?: boolean;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const isDanger = variant === "danger";
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      dismissible={!pending}
      onClose={onCancel}
      icon={
        <span
          aria-hidden="true"
          className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
            isDanger
              ? "border-[var(--status-error-border)] bg-[var(--status-error-subtle)] text-[var(--status-error)]"
              : "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
          }`}
        >
          {isDanger ? <ShieldAlert size={18} strokeWidth={1.75} /> : <AlertTriangle size={18} strokeWidth={1.75} />}
        </span>
      }
    >
      {error && (
        <p role="alert" className="mb-3 rounded-lg border border-[var(--status-error-border)] bg-[var(--status-error-subtle)] px-3 py-2 text-[0.8125rem] font-medium text-[var(--status-error)]">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          {cancelLabel ?? t("lan.cancel")}
        </Button>
        <Button variant={isDanger ? "danger-subtle" : "primary"} disabled={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
