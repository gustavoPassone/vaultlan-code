"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { FileTransferDemo } from "./feature-demos/FileTransferDemo";
import { NotificationsLinksDemo } from "./feature-demos/NotificationsLinksDemo";
import { RemoteControlDemo } from "./feature-demos/RemoteControlDemo";
import { TwoFaDemo } from "./feature-demos/TwoFaDemo";

export function DailyFeatures() {
  const t = useTranslations("Home.daily");

  return (
    <div className="feature-bands">
      {/* Pillar 1: 2FA Codes without wiping Ctrl+C */}
      <article className="feature-band">
        <div className="feature-copy">
          <span className="section-eyebrow">01</span>
          <h3>{t("twoFa.title")}</h3>
          <p>{t("twoFa.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("twoFa.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("twoFa.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual">
          <TwoFaDemo />
        </div>
      </article>

      {/* Pillar 2: Files at full Wi-Fi router speed */}
      <article className="feature-band reversed">
        <div className="feature-copy">
          <span className="section-eyebrow">02</span>
          <h3>{t("files.title")}</h3>
          <p>{t("files.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("files.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("files.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual">
          <FileTransferDemo />
        </div>
      </article>

      {/* Pillar 3: Notifications, Replies & 1-Tap Links */}
      <article className="feature-band">
        <div className="feature-copy">
          <span className="section-eyebrow">03</span>
          <h3>{t("notifications.title")}</h3>
          <p>{t("notifications.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("notifications.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("notifications.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual">
          <NotificationsLinksDemo />
        </div>
      </article>

      {/* Pillar 4: Media, Trackpad & Slide Clicker */}
      <article className="feature-band reversed">
        <div className="feature-copy">
          <span className="section-eyebrow">04</span>
          <h3>{t("remote.title")}</h3>
          <p>{t("remote.description")}</p>
          <ul className="feature-points">
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("remote.point1")}</span>
            </li>
            <li>
              <Check size={16} strokeWidth={2} aria-hidden="true" />
              <span>{t("remote.point2")}</span>
            </li>
          </ul>
        </div>
        <div className="feature-visual">
          <RemoteControlDemo />
        </div>
      </article>
    </div>
  );
}
