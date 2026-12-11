export const guides = [
  { slug: "getting-started", category: "start" },
  { slug: "notifications", category: "daily" },
  { slug: "clipboard-and-links", category: "daily" },
  { slug: "file-transfer", category: "daily" },
  { slug: "media-and-remote", category: "daily" },
  { slug: "privacy-and-security", category: "help" },
  { slug: "troubleshooting", category: "help" },
] as const;

export const guideCategories = ["start", "daily", "help"] as const;
export type GuideSlug = (typeof guides)[number]["slug"];
