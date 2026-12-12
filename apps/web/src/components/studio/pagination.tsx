"use client";
import { useTranslations } from "next-intl";

export function StudioPagination({ page, setPage, hasMore, pending }: {
  page: number; setPage: (page: number) => void; hasMore: boolean; pending: boolean;
}) {
  const t = useTranslations("Studio");
  if (page === 0 && !hasMore) return null;
  return <nav className="studio-pagination" aria-label={t("pagination")}>
    <button className="button" type="button" disabled={page === 0 || pending} onClick={() => setPage(page - 1)}>{t("previous")}</button>
    <span>{t("page", { page: page + 1 })}</span>
    <button className="button" type="button" disabled={!hasMore || pending} onClick={() => setPage(page + 1)}>{t("next")}</button>
  </nav>;
}
