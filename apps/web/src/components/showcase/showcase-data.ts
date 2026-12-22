export type ShowcaseActIndex = 0 | 1 | 2 | 3;

export const SHOWCASE_CONSTANTS = {
  localIp: "192.168.1.42",
  latencyMs: "3 ms",
  batteryPct: "78%",
  twoFaCodeRaw: "849201",
  twoFaCodeSpaced: "849 201",
  twoFaCodeFormatted: "849-201",
  volumeStart: 42,
  volumeEnd: 78,
  actDurationMs: 6400,
} as const;

export type ShowcaseCopy = {
  ariaLabel: string;
  desktopDevice: string;
  phoneDevice: string;
  connectedStatus: string;
  activeSession: string;
  encryptedBadge: string;
  bridgeBadge: string;
  navGroups: {
    connection: string;
    activity: string;
    system: string;
  };
  nav: {
    dashboard: string;
    pairing: string;
    notifications: string;
    shortcuts: string;
    tools: string;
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
  androidSegment: {
    shortcuts: string;
    tools: string;
  };
  telemetry: {
    batteryLabel: string;
    storageLabel: string;
    storageValue: string;
    lanLabel: string;
  };
  dropZoneTitle: string;
  dropZoneSub: string;
  acts: [string, string, string, string];
  pause: string;
  play: string;
  act1: {
    sectionHeading: string;
    filterAll: string;
    filter2fa: string;
    generalApp: string;
    generalTime: string;
    generalTitle: string;
    generalPreview: string;
    chatApp: string;
    chatContact: string;
    chatCount: string;
    chatMsg1: string;
    chatYou: string;
    chatMsg2: string;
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
    titlebarSending: string;
  };
  act3: {
    contextLabel: string;
    contextApp: string;
    prevSlide: string;
    nextSlide: string;
    slideCounterBefore: string;
    slideCounterAfter: string;
    playerSection: string;
    trackTitle: string;
    trackArtist: string;
    desktopPanelTitle: string;
    ringerNormal: string;
    ringerVibrate: string;
    ringerSilent: string;
    flashlightLabel: string;
    flashlightOn: string;
    flashlightOff: string;
    phoneVolLabel: string;
    winVolume: string;
  };
  act4: {
    scannerHeading: string;
    scannerSub: string;
    modeDocument: string;
    readyCtrlV: string;
    docTitle: string;
    docMeta: string;
    phoneScannerTitle: string;
    phoneModeChip: string;
    phoneCapturing: string;
    phoneSent: string;
  };
};

export function buildShowcaseCopy(t: (key: string) => string): ShowcaseCopy {
  return {
    ariaLabel: t("ariaLabel"),
    desktopDevice: t("desktopDevice"),
    phoneDevice: t("phoneDevice"),
    connectedStatus: t("connectedStatus"),
    activeSession: t("activeSession"),
    encryptedBadge: t("encryptedBadge"),
    bridgeBadge: t("bridgeBadge"),
    navGroups: {
      connection: t("navGroupConnection"),
      activity: t("navGroupActivity"),
      system: t("navGroupSystem"),
    },
    nav: {
      dashboard: t("navDashboard"),
      pairing: t("navPairing"),
      notifications: t("navNotifications"),
      shortcuts: t("navShortcuts"),
      tools: t("navTools"),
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
    androidSegment: {
      shortcuts: t("androidSegShortcuts"),
      tools: t("androidSegTools"),
    },
    telemetry: {
      batteryLabel: t("batteryLabel"),
      storageLabel: t("storageLabel"),
      storageValue: t("storageValue"),
      lanLabel: t("lanLabel"),
    },
    dropZoneTitle: t("dropZoneTitle"),
    dropZoneSub: t("dropZoneSub"),
    acts: [t("acts.1"), t("acts.2"), t("acts.3"), t("acts.4")],
    pause: t("pause"),
    play: t("play"),
    act1: {
      sectionHeading: t("act1.sectionHeading"),
      filterAll: t("act1.filterAll"),
      filter2fa: t("act1.filter2fa"),
      generalApp: t("act1.generalApp"),
      generalTime: t("act1.generalTime"),
      generalTitle: t("act1.generalTitle"),
      generalPreview: t("act1.generalPreview"),
      chatApp: t("act1.chatApp"),
      chatContact: t("act1.chatContact"),
      chatCount: t("act1.chatCount"),
      chatMsg1: t("act1.chatMsg1"),
      chatYou: t("act1.chatYou"),
      chatMsg2: t("act1.chatMsg2"),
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
      titlebarSending: t("act2.titlebarSending"),
    },
    act3: {
      contextLabel: t("act3.contextLabel"),
      contextApp: t("act3.contextApp"),
      prevSlide: t("act3.prevSlide"),
      nextSlide: t("act3.nextSlide"),
      slideCounterBefore: t("act3.slideCounterBefore"),
      slideCounterAfter: t("act3.slideCounterAfter"),
      playerSection: t("act3.playerSection"),
      trackTitle: t("act3.trackTitle"),
      trackArtist: t("act3.trackArtist"),
      desktopPanelTitle: t("act3.desktopPanelTitle"),
      ringerNormal: t("act3.ringerNormal"),
      ringerVibrate: t("act3.ringerVibrate"),
      ringerSilent: t("act3.ringerSilent"),
      flashlightLabel: t("act3.flashlightLabel"),
      flashlightOn: t("act3.flashlightOn"),
      flashlightOff: t("act3.flashlightOff"),
      phoneVolLabel: t("act3.phoneVolLabel"),
      winVolume: t("act3.winVolume"),
    },
    act4: {
      scannerHeading: t("act4.scannerHeading"),
      scannerSub: t("act4.scannerSub"),
      modeDocument: t("act4.modeDocument"),
      readyCtrlV: t("act4.readyCtrlV"),
      docTitle: t("act4.docTitle"),
      docMeta: t("act4.docMeta"),
      phoneScannerTitle: t("act4.phoneScannerTitle"),
      phoneModeChip: t("act4.phoneModeChip"),
      phoneCapturing: t("act4.phoneCapturing"),
      phoneSent: t("act4.phoneSent"),
    },
  };
}
