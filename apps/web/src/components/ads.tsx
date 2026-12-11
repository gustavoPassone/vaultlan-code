"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";
import { site } from "@/config/site";

export function AdSlot({ slot }: { slot: keyof typeof site.adSlots }) {
  const id = site.adSlots[slot];
  const started = useRef(false);
  const enabled = !!id && /^ca-pub-\d{16}$/.test(site.adsenseClient) && /^\d+$/.test(id);
  useEffect(() => {
    if (!enabled || started.current) return;
    const page = window as Window & { adsbygoogle?: object[] };
    try {
      (page.adsbygoogle ??= []).push({});
      started.current = true;
    } catch {}
  }, [enabled]);
  if (!enabled) return null;

  return (
    <div className="ad-slot">
      <Script id="vaultlan-adsense" strategy="afterInteractive"
        src={"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + site.adsenseClient}
        crossOrigin="anonymous" />
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={site.adsenseClient}
        data-ad-slot={id} data-ad-format="horizontal" />
    </div>
  );
}
