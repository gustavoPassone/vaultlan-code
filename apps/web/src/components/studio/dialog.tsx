"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";

export function StudioDialog({ title, onClose, children, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const t = useTranslations("Studio");
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);
  return <dialog ref={dialog} className={wide ? "studio-dialog studio-dialog-wide" : "studio-dialog"} aria-labelledby={id}
    onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="studio-dialog-head"><h2 id={id}>{title}</h2>
      <button className="button icon-button" type="button" aria-label={t("close")} onClick={onClose}><X size={19} strokeWidth={1.75} aria-hidden /></button>
    </div>
    {children}
  </dialog>;
}
