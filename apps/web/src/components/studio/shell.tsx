"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, FileText, Image, Mail, Plus, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { site } from "@/config/site";

const items = [
  { href: "/studio", key: "posts", Icon: FileText },
  { href: "/studio/posts/new", key: "newPost", Icon: Plus },
  { href: "/studio/media", key: "media", Icon: Image },
  { href: "/studio/subscribers", key: "newsletter", Icon: Mail },
] as const;

export function StudioShell({ mode, children }: { mode: "local" | "access"; children: React.ReactNode }) {
  const t = useTranslations("Studio");
  const path = usePathname();
  return <div className="studio-shell">
    <a className="skip-link" href="#studio-content">{t("skip")}</a>
    <aside className="studio-sidebar">
      <Link className="studio-logo" href="/studio">
        <span className="brand-symbol"><ShieldCheck size={20} strokeWidth={1.75} aria-hidden /></span>
        <strong>{site.name}</strong><small>{t("name")}</small>
      </Link>
      <nav aria-label={t("navigation")}>
        {items.map(({ href, key, Icon }) => {
          const active = path === href || (key === "posts" && path.startsWith("/studio/posts/") && path !== "/studio/posts/new");
          return <Link href={href} key={href} aria-label={t(key)} aria-current={active ? "page" : undefined} title={t(key)}>
            <Icon size={18} strokeWidth={1.75} aria-hidden /><span>{t(key)}</span>
          </Link>;
        })}
      </nav>
      <div className="studio-sidebar-footer">
        <Link href="/pt/blog" target="_blank" rel="noopener noreferrer" aria-label={t("publicBlog")} title={t("publicBlog")}>
          <ArrowUpRight size={17} strokeWidth={1.75} aria-hidden /><span>{t("publicBlog")}</span>
        </Link>
        <small><span className="studio-dot" aria-hidden />{t(mode === "local" ? "local" : "access")}</small>
      </div>
    </aside>
    <main className="studio-main" id="studio-content">{children}</main>
  </div>;
}
