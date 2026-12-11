export const site = {
  origin: "https://vaultlan.com",
  name: "VaultLAN",
  github: "https://github.com/gustavoPassone/vaultlan-code",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "",
  adsenseClient: process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "",
  adSlots: {
    download_thanks_banner: process.env.NEXT_PUBLIC_ADSENSE_DOWNLOAD_SLOT,
    blog_index_inline: process.env.NEXT_PUBLIC_ADSENSE_BLOG_INDEX_SLOT,
    blog_article_top: process.env.NEXT_PUBLIC_ADSENSE_ARTICLE_TOP_SLOT,
    blog_article_middle: process.env.NEXT_PUBLIC_ADSENSE_ARTICLE_MIDDLE_SLOT,
    blog_article_bottom: process.env.NEXT_PUBLIC_ADSENSE_ARTICLE_BOTTOM_SLOT,
  },
} as const;
