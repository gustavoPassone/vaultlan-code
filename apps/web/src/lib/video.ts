export function safeEmbedUrl(value?: string) {
  if (!value) return undefined;
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port) return undefined;

  const youtube = url.hostname === "www.youtube-nocookie.com" && /^\/embed\/[\w-]{11}$/.test(url.pathname);
  const vimeo = url.hostname === "player.vimeo.com" && /^\/video\/\d{1,16}$/.test(url.pathname);
  return youtube || vimeo ? url.origin + url.pathname : undefined;
}
