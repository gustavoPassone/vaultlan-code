import { NextIntlClientProvider } from "next-intl";
import { studioLocale, studioSession } from "@/lib/studio-session";
import { StudioShell } from "@/components/studio/shell";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const { mode } = await studioSession();
  const locale = await studioLocale();
  const { default: messages } = await import("../../../../messages/" + locale + ".json");
  return <NextIntlClientProvider locale={locale} messages={{ Studio: messages.Studio, Blog: messages.Blog, Site: messages.Site }}>
    <StudioShell mode={mode}>{children}</StudioShell>
  </NextIntlClientProvider>;
}
