import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { studioLocale } from "@/lib/studio-session";
import "../globals.css";
import "./studio.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-space-grotesk",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-jakarta",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
  variable: "--font-jetbrains",
});

export const metadata: Metadata = { title: "VaultLAN Studio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function StudioRoot({ children }: { children: React.ReactNode }) {
  const locale = await studioLocale();
  return (
    <html lang={locale} className={[spaceGrotesk.variable, jakarta.variable, mono.variable].join(" ")}>
      <body>{children}</body>
    </html>
  );
}
