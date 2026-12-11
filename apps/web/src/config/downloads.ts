export const downloads = {
  windows: {
    store: process.env.NEXT_PUBLIC_WINDOWS_STORE_URL,
    installer: process.env.NEXT_PUBLIC_WINDOWS_EXE_URL,
    uptodown: process.env.NEXT_PUBLIC_WINDOWS_UPTODOWN_URL,
  },
  android: {
    apk: process.env.NEXT_PUBLIC_ANDROID_APK_URL,
    uptodown: process.env.NEXT_PUBLIC_ANDROID_UPTODOWN_URL,
    galaxy: process.env.NEXT_PUBLIC_ANDROID_GALAXY_URL,
  },
} as const;

export const releaseHashes = {
  windows: process.env.NEXT_PUBLIC_WINDOWS_EXE_SHA256,
  android: process.env.NEXT_PUBLIC_ANDROID_APK_SHA256,
} as const;

export type Platform = keyof typeof downloads;
export type DownloadSource = keyof typeof downloads.windows | keyof typeof downloads.android;

export const platforms = ["windows", "android"] as const;

export const downloadSources = {
  windows: ["store", "installer", "uptodown"],
  android: ["apk", "uptodown", "galaxy"],
} as const satisfies Record<Platform, readonly DownloadSource[]>;

export function downloadPlatform(value: unknown): Platform {
  return value === "android" ? "android" : "windows";
}

export function downloadSource(platform: Platform, value: unknown): DownloadSource {
  const sources: readonly DownloadSource[] = downloadSources[platform];
  return sources.find((source) => source === value) ?? sources[0];
}

export function downloadUrl(platform: Platform, source: DownloadSource) {
  const sources: Partial<Record<DownloadSource, string>> = downloads[platform];
  const value = sources[source];
  const url = value && URL.parse(value);
  return url && url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
}

export function thanksPath(locale: string, platform: Platform, source = downloadSource(platform, undefined)) {
  return "/" + locale + "/download/thanks?platform=" + platform + "&source=" + source;
}
