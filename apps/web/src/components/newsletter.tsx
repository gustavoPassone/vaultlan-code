"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { Locale } from "@/lib/seo";

export function Newsletter({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  const t = useTranslations("Newsletter");
  const [status, setStatus] = useState<"idle" | "sending" | "invalid" | "unavailable" | "success">("idle");

  async function subscribe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setStatus("sending");
    try {
      const response = await fetch("/api/newsletter", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), website: form.get("website"), locale }),
      });
      setStatus(response.ok ? "success" : response.status === 400 ? "invalid" : "unavailable");
    } catch {
      setStatus("unavailable");
    }
  }

  return <section className={compact ? "newsletter compact-newsletter" : "newsletter panel"}>
    <Mail width={20} height={20} strokeWidth={1.75} aria-hidden />
    <h2>{t("title")}</h2>
    <p>{t("description")}</p>
    <form onSubmit={subscribe}>
      <label className="sr-only" htmlFor={compact ? "footer-email" : "page-email"}>{t("email")}</label>
      <input type="email" id={compact ? "footer-email" : "page-email"} name="email" autoComplete="email"
        placeholder={t("email")} required maxLength={254} />
      <div hidden aria-hidden><label>{t("website")}<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <button className="vault-btn vault-btn-primary" type="submit" disabled={status === "sending" || status === "success"}>
        {t(status === "sending" ? "sending" : "subscribe")}
        <ArrowRight size={16} strokeWidth={1.75} className="vault-btn-icon vault-btn-icon-shift" aria-hidden />
      </button>
    </form>
    {status !== "idle" && status !== "sending" && <p className="newsletter-status" data-state={status} role="status">{t(status)}</p>}
    <Link className="text-link" href={"/" + locale + "/privacy"}>{t("privacy")}</Link>
  </section>;
}
