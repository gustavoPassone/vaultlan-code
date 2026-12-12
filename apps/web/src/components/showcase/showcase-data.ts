export type ShowcaseActIndex = 0 | 1 | 2 | 3;

export const SHOWCASE_CONSTANTS = {
  localIp: "192.168.1.42",
  latencyMs: "3 ms",
  batteryPct: "78%",
  twoFaCodeRaw: "849201",
  twoFaCodeFormatted: "849-201",
  volumeStart: 42,
  volumeEnd: 78,
  actDurationSeconds: 4.5,
} as const;

export type ShowcaseCopy = {
  ariaLabel: string;
  desktopDevice: string;
  phoneDevice: string;
  connectedStatus: string;
  connectedToPhone: string;
  activeSession: string;
  encryptedBadge: string;
  bridgeBadge: string;
  nav: {
    dashboard: string;
    pairing: string;
    notifications: string;
    docs: string;
    blog: string;
    settings: string;
  };
  androidNav: {
    connection: string;
    shortcuts: string;
    docs: string;
    settings: string;
  };
  telemetry: {
    batteryLabel: string;
    storageLabel: string;
    storageValue: string;
    lanLabel: string;
  };
  dropZoneTitle: string;
  dropZoneSub: string;
  activityTitle: string;
  acts: [string, string, string, string];
  pause: string;
  play: string;
  act1: {
    smsIssuer: string;
    smsBody: string;
    toastTitle: string;
    ctrlCSafe: string;
    copyBtn: string;
    copiedBtn: string;
  };
  act2: {
    fileName: string;
    fileSize: string;
    fileSpeed: string;
    receiving: string;
    savedTo: string;
  };
  act3: {
    playerSection: string;
    trackTitle: string;
    trackArtist: string;
    winVolume: string;
    playing: string;
    paused: string;
  };
  act4: {
    shareTitle: string;
    shareUrl: string;
    shareAction: string;
    openedTitle: string;
    openedMeta: string;
  };
};

export function buildShowcaseCopy(t: (key: string) => string): ShowcaseCopy {
  return {
    ariaLabel: t("ariaLabel"),
    desktopDevice: t("desktopDevice"),
    phoneDevice: t("phoneDevice"),
    connectedStatus: t("connectedStatus"),
    connectedToPhone: t("connectedToPhone"),
    activeSession: t("activeSession"),
    encryptedBadge: t("encryptedBadge"),
    bridgeBadge: t("bridgeBadge"),
    nav: {
      dashboard: t("navDashboard"),
      pairing: t("navPairing"),
      notifications: t("navNotifications"),
      docs: t("navDocs"),
      blog: t("navBlog"),
      settings: t("navSettings"),
    },
    androidNav: {
      connection: t("androidNavConnection"),
      shortcuts: t("androidNavShortcuts"),
      docs: t("androidNavDocs"),
      settings: t("androidNavSettings"),
    },
    telemetry: {
      batteryLabel: t("batteryLabel"),
      storageLabel: t("storageLabel"),
      storageValue: t("storageValue"),
      lanLabel: t("lanLabel"),
    },
    dropZoneTitle: t("dropZoneTitle"),
    dropZoneSub: t("dropZoneSub"),
    activityTitle: t("activityTitle"),
    acts: [t("acts.1"), t("acts.2"), t("acts.3"), t("acts.4")],
    pause: t("pause"),
    play: t("play"),
    act1: {
      smsIssuer: t("act1.smsIssuer"),
      smsBody: t("act1.smsBody"),
      toastTitle: t("act1.toastTitle"),
      ctrlCSafe: t("act1.ctrlCSafe"),
      copyBtn: t("act1.copyBtn"),
      copiedBtn: t("act1.copiedBtn"),
    },
    act2: {
      fileName: t("act2.fileName"),
      fileSize: t("act2.fileSize"),
      fileSpeed: t("act2.fileSpeed"),
      receiving: t("act2.receiving"),
      savedTo: t("act2.savedTo"),
    },
    act3: {
      playerSection: t("act3.playerSection"),
      trackTitle: t("act3.trackTitle"),
      trackArtist: t("act3.trackArtist"),
      winVolume: t("act3.winVolume"),
      playing: t("act3.playing"),
      paused: t("act3.paused"),
    },
    act4: {
      shareTitle: t("act4.shareTitle"),
      shareUrl: t("act4.shareUrl"),
      shareAction: t("act4.shareAction"),
      openedTitle: t("act4.openedTitle"),
      openedMeta: t("act4.openedMeta"),
    },
  };
}
