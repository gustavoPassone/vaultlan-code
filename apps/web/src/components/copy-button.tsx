"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";

export function CopyButton({ text, label, className = "button small" }: {
  text: string; label?: string; className?: string;
}) {
  const t = useTranslations("Site");
  const [status, setStatus] = useState<"idle" | "copied" | "copyError">("idle");
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(reset.current), []);
  return <button type="button" className={className} data-copy={status} onClick={async () => {
    clearTimeout(reset.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("copyError");
    }
    reset.current = setTimeout(() => setStatus("idle"), 1800);
  }}>
    <span className="copy-icons" aria-hidden>
      <Copy size={16} strokeWidth={1.75} />
      <Check size={16} strokeWidth={1.75} />
    </span>
    <span aria-live="polite">{status === "idle" ? label ?? t("copy") : t(status)}</span>
  </button>;
}
