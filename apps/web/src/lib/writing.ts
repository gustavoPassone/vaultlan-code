export function readingStats(text: string) {
  const words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  return { words, minutes: Math.max(1, Math.ceil(words / 220)) };
}

export function slugFromTitle(title: string) {
  return title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").slice(0, 160).replace(/^-+|-+$/g, "");
}
export const codeLanguages = ["text", "typescript", "bash", "json", "powershell", "kotlin", "rust"] as const;

