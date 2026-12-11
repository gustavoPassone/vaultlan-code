"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { useTranslations } from "next-intl";

export function VideoEmbed({ url, title }: { url: string; title: string }) {
  const t = useTranslations("Blog");
  const [loaded, setLoaded] = useState(false);
  const label = title || t("video");
  return <div className="video-embed">
    {loaded ? <iframe src={url} title={label}
      sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="no-referrer"
      allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
      : <button className="button" type="button" onClick={() => setLoaded(true)}>
        <Play size={18} strokeWidth={1.75} aria-hidden />{t("loadVideo", { title: label })}
      </button>}
  </div>;
}
