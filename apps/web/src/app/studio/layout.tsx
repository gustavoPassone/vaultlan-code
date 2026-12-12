import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { studioLocale } from "@/lib/studio-session";
import "../globals.css";
import "./studio.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap", variable: "--font-jakarta" });
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-jetbrains" });

export const metadata: Metadata = { title: "VaultLAN Studio", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function StudioRoot({ children }: { children: React.ReactNode }) {
  const locale = await studioLocale();
  return <html lang={locale} className={[jakarta.variable, inter.variable, mono.variable].join(" ")}>
    <body>{children}</body>
  </html>;
}
