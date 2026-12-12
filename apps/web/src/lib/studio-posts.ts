import { z } from "zod";
import { ApiError, pagination, readBody } from "./http";
import { categories, locales, listAllPostsForAdmin, listTranslations, parsePostInput, statuses } from "./posts-repo";

const filters = z.object({
  locale: z.enum(locales).nullable(),
  status: z.enum(statuses).nullable(),
  category: z.enum(categories).nullable(),
  search: z.string().max(200).nullable(),
  translation_group_id: z.uuidv4().nullable(),
});

export function postsQuery(url: URL) {
  const values = filters.safeParse({
    locale: url.searchParams.get("locale"),
    status: url.searchParams.get("status"),
    category: url.searchParams.get("category"),
    search: url.searchParams.get("search"),
    translation_group_id: url.searchParams.get("translation_group_id"),
  });
  if (!values.success) throw new ApiError(400, "INVALID_POST_FILTER");
  const { locale, status, category, search, translation_group_id } = values.data;
  return {
    ...pagination(url),
    locale: locale ?? undefined,
    status: status ?? undefined,
    category: category ?? undefined,
    search: search ?? undefined,
    group: translation_group_id ?? undefined,
  };
}

export async function readPost(request: Request) {
  const body = await readBody(request, "application/json", 512 * 1024);
  const json = await body.json().catch(() => {
    throw new ApiError(400, "INVALID_JSON");
  });
  return parsePostInput(json);
}

export async function studioPostPage(db: D1Database, filters: Parameters<typeof listAllPostsForAdmin>[1]) {
  const checkedAt = Date.now();
  const { results: posts } = await listAllPostsForAdmin(db, filters);
  const translations = await listTranslations(db, [...new Set(posts.map((post) => post.translation_group_id))]);
  return { posts, translations, checkedAt };
}
