import { hasLocale } from "next-intl";
import { StudioPostEditor } from "@/components/studio/post-editor";
import { routing } from "@/i18n/routing";
import { listTranslations, requireDatabase } from "@/lib/posts-repo";
import { studioLocale, studioSession } from "@/lib/studio-session";

export default async function NewStudioPost({ searchParams }: PageProps<"/studio/posts/new">) {
  const { env } = await studioSession();
  const query = await searchParams;
  const locale = typeof query.locale === "string" && hasLocale(routing.locales, query.locale) ? query.locale : await studioLocale();
  const group = typeof query.group === "string" && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(query.group)
    ? query.group.toLowerCase() : undefined;
  const translations = group ? await listTranslations(requireDatabase(env), [group]) : [];
  return <StudioPostEditor locale={locale} initialGroup={group} translations={translations} />;
}
