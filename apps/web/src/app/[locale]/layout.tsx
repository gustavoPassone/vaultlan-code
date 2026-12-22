import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { notFound } from "next/navigation";
import Script from "next/script";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { AmbientSiteBackground } from "@/components/motion/AmbientSiteBackground";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { routing } from "@/i18n/routing";
import { site } from "@/config/site";
import "../globals.css";
import "../showcase.css";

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

const jetBrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
  variable: "--font-jetbrains",
});

export const metadata: Metadata = { metadataBase: new URL(site.origin) };

const restoreTheme = "try{if(localStorage.getItem('vaultlan-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${jakarta.variable} ${jetBrains.variable}`}
    >
      <body>
        <Script id="vaultlan-theme" strategy="beforeInteractive">{restoreTheme}</Script>
        <NextIntlClientProvider>
          <AmbientSiteBackground />
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
