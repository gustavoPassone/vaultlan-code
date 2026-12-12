import { notFound } from "next/navigation";
import { StudioPostEditor } from "@/components/studio/post-editor";
import { getPostById, listTranslations, requireDatabase, sanitizedContent } from "@/lib/posts-repo";
import { studioSession } from "@/lib/studio-session";

export default async function EditStudioPost({ params }: PageProps<"/studio/posts/[id]">) {
  const { env } = await studioSession();
  const { id } = await params;
  if (!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id)) notFound();
  const db = requireDatabase(env);
  const post = await getPostById(db, id);
  if (!post) notFound();
  const translations = await listTranslations(db, [post.translation_group_id]);
  return <StudioPostEditor key={post.id} locale={post.locale} initialGroup={post.translation_group_id}
    translations={translations} initial={{ ...post, content_html: sanitizedContent(post.content_html) }} />;
}
