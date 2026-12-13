"use client";

import { useRef } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { FileTransferDemo } from "./feature-demos/FileTransferDemo";
import { NotificationsLinksDemo } from "./feature-demos/NotificationsLinksDemo";
import { RemoteControlDemo } from "./feature-demos/RemoteControlDemo";
import { TwoFaDemo } from "./feature-demos/TwoFaDemo";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function DailyFeatures() {
  const t = useTranslations("Home.daily");
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const bands = root.querySelectorAll<HTMLElement>("[data-feature-band]");
        bands.forEach((band) => {
          const children = band.querySelectorAll<HTMLElement>("[data-feature-part]");
          gsap.from(children, {
            y: 22,
            opacity: 0,
            duration: 0.7,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: band,
              start: "top 84%",
              once: true,
            },
          });
        });
      });

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className="feature-bands">
      {/* Pillar 1: 2FA Codes without wiping Ctrl+C */}
      <article className="feature-band" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">01</span>
          <h3>{t("twoFa.title")}</h3>
          <p>{t("twoFa.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("twoFa.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("twoFa.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <TwoFaDemo />
        </div>
      </article>

      {/* Pillar 2: Files at full Wi-Fi router speed */}
      <article className="feature-band reversed" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">02</span>
          <h3>{t("files.title")}</h3>
          <p>{t("files.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("files.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("files.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <FileTransferDemo />
        </div>
      </article>

      {/* Pillar 3: Notifications, Replies & 1-Tap Links (3 Clean Separated Scenes) */}
      <article className="feature-band" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">03</span>
          <h3>{t("notifications.title")}</h3>
          <p>{t("notifications.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("notifications.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("notifications.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <NotificationsLinksDemo />
        </div>
      </article>

      {/* Pillar 4: Media, Trackpad & Slide Clicker (3 Clean Separated Scenes) */}
      <article className="feature-band reversed" data-feature-band>
        <div className="feature-copy" data-feature-part>
          <span className="section-eyebrow">04</span>
          <h3>{t("remote.title")}</h3>
          <p>{t("remote.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("remote.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden />
              <span>{t("remote.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual" data-feature-part>
          <RemoteControlDemo />
        </div>
      </article>
    </div>
  );
}
