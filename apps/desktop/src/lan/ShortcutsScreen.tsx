import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  BatteryWarning,
  BellOff,
  BellRing,
  Camera,
  Clock,
  Flashlight,
  Globe,
  Link2,
  Lock,
  MessageCircle,
  MonitorOff,
  Moon,
  Music2,
  Phone,
  Settings2,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  Vibrate,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  BreadcrumbPath,
  Button,
  Input,
  InsetGroup,
  InsetRow,
  SectionHeading,
  Slider,
  Switch,
  useToast,
} from "../components/ui";
import { errorKey, type Snapshot } from "./api";
import type { ControlsState } from "./PhaseThree";

export type PhoneRingerMode = "NORMAL" | "VIBRATE" | "SILENT";
export type PhoneAppKey = "CAMERA" | "WHATSAPP" | "SPOTIFY" | "BROWSER" | "SETTINGS";
export type SleepTimerMode = "SLEEP" | "DISPLAY_OFF" | "LOCK";

export interface PhoneState {
  ringerMode: PhoneRingerMode;
  dndEnabled: boolean;
  flashlightOn: boolean;
  brightnessPercent: number;
  keepScreenOn: boolean;
  canModifyDnd: boolean;
  canModifyBrightness: boolean;
  isRinging: boolean;
}

export interface SleepTimerView {
  active: boolean;
  mode: SleepTimerMode | null;
  remainingSec: number;
  totalSec: number;
}

type PhoneCommandPayload =
  | { action: "SET_RINGER_MODE"; ringerMode: PhoneRingerMode }
  | { action: "SET_DND"; enabled: boolean }
  | { action: "TOGGLE_FLASHLIGHT"; enabled: boolean }
  | { action: "SET_BRIGHTNESS"; percent: number }
  | { action: "SET_KEEP_SCREEN_ON"; enabled: boolean }
  | { action: "DIAL_NUMBER"; phoneNumber: string }
  | { action: "OPEN_PHONE_APP"; appKey: PhoneAppKey };

const BRIGHTNESS_LOCK_MS = 350;
const BRIGHTNESS_THROTTLE_MS = 60;

function isValidDialNumber(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 24) return false;
  if (!/^[0-9+\-() ]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 3;
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function usePhoneState(connected: boolean) {
  const [phone, setPhone] = useState<PhoneState | null>(null);

  useEffect(() => {
    if (!connected || !isTauri()) {
      setPhone(null);
      return;
    }
    let alive = true;
    let updated = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      dispose = await listen<PhoneState | null>("lan:phone-state", ({ payload }) => {
        updated = true;
        if (alive) setPhone(payload);
      });
      if (!alive) {
        dispose();
        return;
      }
      const initial = await invoke<PhoneState | null>("get_phone_state");
      if (alive && !updated) setPhone(initial);
    })().catch(() => {});

    return () => {
      alive = false;
      dispose?.();
    };
  }, [connected]);

  return phone;
}

export function useSleepTimer() {
  const [timer, setTimer] = useState<SleepTimerView>({
    active: false,
    mode: null,
    remainingSec: 0,
    totalSec: 0,
  });

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    let updated = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      dispose = await listen<SleepTimerView>("lan:sleep-timer", ({ payload }) => {
        updated = true;
        if (alive) setTimer(payload);
      });
      if (!alive) {
        dispose();
        return;
      }
      const initial = await invoke<SleepTimerView>("get_sleep_timer_state");
      if (alive && !updated) setTimer(initial);
    })().catch(() => {});

    return () => {
      alive = false;
      dispose?.();
    };
  }, []);

  return timer;
}

export function ShortcutsScreen({
  snapshot,
  controls,
  onOpenPairing,
}: {
  snapshot: Snapshot;
  controls?: ControlsState;
  onOpenPairing: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const connected = snapshot.phase === "connected" && !!snapshot.peer;
  const inputSupported = snapshot.deviceStatus?.features?.includes("input") ?? false;
  const ringSupported = snapshot.deviceStatus?.features?.includes("ring") ?? false;
  const phone = usePhoneState(connected && inputSupported);
  const sleepTimer = useSleepTimer();

  const [pending, setPending] = useState(false);
  const [dialInput, setDialInput] = useState("");
  const [dialError, setDialError] = useState<string>();
  const [dialShake, setDialShake] = useState(0);
  const [timerMode, setTimerMode] = useState<SleepTimerMode>("SLEEP");

  const [brightness, setBrightness] = useState(60);
  const draggingRef = useRef(false);
  const ignoreUntilRef = useRef(0);
  const lastSentAtRef = useRef(0);

  useEffect(() => {
    if (!phone) return;
    if (draggingRef.current) return;
    const now = Date.now();
    if (now < ignoreUntilRef.current) {
      const wait = ignoreUntilRef.current - now;
      const timerId = window.setTimeout(() => {
        if (!draggingRef.current) setBrightness(phone.brightnessPercent);
      }, wait + 16);
      return () => window.clearTimeout(timerId);
    }
    setBrightness(phone.brightnessPercent);
  }, [phone]);

  const sendPhone = useCallback(
    async (command: PhoneCommandPayload, successKey?: string) => {
      if (!isTauri() || !connected || !inputSupported) return false;
      try {
        await invoke("send_phone_command", { command });
        if (successKey) toast.success(t(successKey));
        return true;
      } catch (err) {
        toast.error(t(errorKey(err)));
        return false;
      }
    },
    [connected, inputSupported, t, toast],
  );

  async function toggleRing() {
    if (!isTauri() || !ringSupported || pending) return;
    setPending(true);
    try {
      await invoke("toggle_phone_ring");
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setPending(false);
    }
  }

  async function handleDialSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = dialInput.trim();
    if (!isValidDialNumber(trimmed)) {
      const msg = t("phoneShortcuts.dialInvalid");
      setDialError(msg);
      setDialShake((v) => v + 1);
      toast.warning(msg);
      return;
    }
    setDialError(undefined);
    const ok = await sendPhone({ action: "DIAL_NUMBER", phoneNumber: trimmed }, "phoneShortcuts.dialOpened");
    if (ok) setDialInput("");
    else setDialShake((v) => v + 1);
  }

  async function handleSetTimer(minutes: 15 | 30 | 60) {
    if (!isTauri()) return;
    try {
      await invoke("set_sleep_timer", { minutes, mode: timerMode });
      toast.success(t("sleepTimer.scheduled", { minutes }));
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleCancelTimer() {
    if (!isTauri()) return;
    try {
      await invoke("cancel_sleep_timer");
      toast.info(t("sleepTimer.cancelled"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  const batteryLevel = snapshot.deviceStatus?.batteryLevel;
  const isCharging = snapshot.deviceStatus?.isCharging ?? false;
  const lowBattery =
    connected &&
    typeof batteryLevel === "number" &&
    batteryLevel <= 15 &&
    !isCharging &&
    (phone?.canModifyBrightness ?? false) &&
    brightness > 25;
  const isRinging = Boolean(controls?.ringing || phone?.isRinging);

  const phoneApps: { key: PhoneAppKey; labelKey: string; Icon: typeof Camera }[] = [
    { key: "CAMERA", labelKey: "phoneShortcuts.appCamera", Icon: Camera },
    { key: "WHATSAPP", labelKey: "phoneShortcuts.appWhatsapp", Icon: MessageCircle },
    { key: "SPOTIFY", labelKey: "phoneShortcuts.appSpotify", Icon: Music2 },
    { key: "BROWSER", labelKey: "phoneShortcuts.appBrowser", Icon: Globe },
    { key: "SETTINGS", labelKey: "phoneShortcuts.appSettings", Icon: Settings2 },
  ];

  const ringerModes: { mode: PhoneRingerMode; labelKey: string; Icon: typeof Volume2 }[] = [
    { mode: "NORMAL", labelKey: "phoneShortcuts.ringerNormal", Icon: Volume2 },
    { mode: "VIBRATE", labelKey: "phoneShortcuts.ringerVibrate", Icon: Vibrate },
    { mode: "SILENT", labelKey: "phoneShortcuts.ringerSilent", Icon: VolumeX },
  ];

  const timerModes: { mode: SleepTimerMode; labelKey: string; Icon: typeof Moon }[] = [
    { mode: "SLEEP", labelKey: "sleepTimer.modeSleep", Icon: Moon },
    { mode: "DISPLAY_OFF", labelKey: "sleepTimer.modeDisplay", Icon: MonitorOff },
    { mode: "LOCK", labelKey: "sleepTimer.modeLock", Icon: Lock },
  ];

  const sleepTimerSection = (
    <section aria-label={t("sleepTimer.title")} data-bento-card="">
      <SectionHeading
        title={t("sleepTimer.title")}
        icon={<Clock size={16} strokeWidth={1.75} />}
        action={
          sleepTimer.active && sleepTimer.mode ? (
            <Badge variant="accent" dot>
              {t(
                sleepTimer.mode === "SLEEP"
                  ? "sleepTimer.modeSleep"
                  : sleepTimer.mode === "DISPLAY_OFF"
                    ? "sleepTimer.modeDisplay"
                    : "sleepTimer.modeLock",
              )}
            </Badge>
          ) : undefined
        }
      />
      <InsetGroup>
        {sleepTimer.active ? (
          <InsetRow className="grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-[0.75rem] text-[var(--text-secondary)]">
                  {t("sleepTimer.activeLabel")}
                </span>
                <span className="font-tabular mt-0.5 block text-[1.625rem] font-bold tracking-tight text-[var(--text-primary)]">
                  {formatCountdown(sleepTimer.remainingSec)}
                </span>
              </div>
              <Button variant="danger-subtle" size="sm" onClick={() => void handleCancelTimer()}>
                <X size={14} strokeWidth={1.75} aria-hidden="true" />
                {t("lan.cancel")}
              </Button>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]">
              <div
                className="h-full origin-left rounded-full bg-[var(--accent-primary)] transition-transform duration-300 ease-out"
                style={{
                  transform: `scaleX(${
                    sleepTimer.totalSec > 0 ? Math.min(1, sleepTimer.remainingSec / sleepTimer.totalSec) : 0
                  })`,
                }}
              />
            </div>
          </InsetRow>
        ) : (
          <>
            <InsetRow>
              <div
                role="radiogroup"
                aria-label={t("sleepTimer.actionLabel")}
                className="grid grid-cols-3 divide-x divide-[var(--divider-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {timerModes.map(({ mode, labelKey, Icon }) => {
                  const active = timerMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTimerMode(mode)}
                      className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 border-0 px-2 text-[0.78125rem] font-medium transition-colors duration-150 ${
                        active
                          ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] font-semibold"
                          : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon size={13} strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{t(labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </InsetRow>
            <InsetRow className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[0.8125rem] text-[var(--text-secondary)]">{t("sleepTimer.pickDuration")}</span>
              <div className="flex items-center gap-2">
                {([15, 30, 60] as const).map((mins) => (
                  <Button
                    key={mins}
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleSetTimer(mins)}
                  >
                    <span className="font-tabular">{t("sleepTimer.minutesShort", { minutes: mins })}</span>
                  </Button>
                ))}
              </div>
            </InsetRow>
          </>
        )}
      </InsetGroup>
    </section>
  );

  if (!connected) {
    return (
      <div className="grid gap-6">
        <InsetGroup elevated>
          <InsetRow className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
              >
                <Smartphone size={19} strokeWidth={1.75} />
              </span>
              <div>
                <h2 className="m-0 font-[var(--font-display)] text-[1rem] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                  {t("phoneShortcuts.disconnectedTitle")}
                </h2>
                <p className="mt-0.5 mb-0 text-[0.84375rem] text-[var(--text-secondary)]">
                  {t("phoneShortcuts.disconnectedBody")}
                </p>
              </div>
            </div>
            <Button variant="primary" size="sm" onClick={onOpenPairing}>
              <Link2 size={14} strokeWidth={1.75} aria-hidden="true" />
              {t("ui.goToPairing")}
            </Button>
          </InsetRow>
        </InsetGroup>

        <div className="max-w-xl">{sleepTimerSection}</div>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {/* Contextual Top Banner — appears ONLY when relevant */}
      {isRinging ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)] px-4 py-3"
        >
          <div className="flex items-center gap-2.5 text-[var(--status-warning)]">
            <BellRing size={17} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[0.875rem] font-semibold text-[var(--text-primary)]">
              {t("phoneShortcuts.ringingBanner")}
            </span>
          </div>
          <Button variant="primary" size="sm" disabled={pending} onClick={() => void toggleRing()}>
            {t("phase3.stopRing")}
          </Button>
        </div>
      ) : lowBattery ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)] px-4 py-3"
        >
          <div className="flex items-center gap-2.5 text-[var(--status-warning)]">
            <BatteryWarning size={17} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[0.84375rem] font-medium text-[var(--text-primary)]">
              {t("phoneShortcuts.lowBatteryTip", { level: batteryLevel })}
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              ignoreUntilRef.current = Date.now() + BRIGHTNESS_LOCK_MS;
              setBrightness(20);
              void sendPhone({ action: "SET_BRIGHTNESS", percent: 20 }, "phoneShortcuts.brightnessUpdated");
            }}
          >
            {t("phoneShortcuts.setBrightness20")}
          </Button>
        </div>
      ) : phone?.dndEnabled ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-4 py-2.5"
        >
          <div className="flex items-center gap-2 text-[var(--accent-text)]">
            <BellOff size={15} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[0.84375rem] font-medium text-[var(--text-primary)]">
              {t("phoneShortcuts.dndActiveBanner")}
            </span>
          </div>
          {phone.canModifyDnd && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void sendPhone({ action: "SET_DND", enabled: false })}
            >
              {t("phoneShortcuts.disableDnd")}
            </Button>
          )}
        </div>
      ) : null}

      {/* Two balanced columns — zero nested card soup */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Phone Sound & Hardware */}
        <section aria-label={t("phoneShortcuts.hardwareTitle")} className="lg:col-span-6" data-bento-card="">
          <SectionHeading
            title={t("phoneShortcuts.hardwareTitle")}
            icon={<Smartphone size={16} strokeWidth={1.75} />}
          />
          <InsetGroup>
            {/* Sound Profile Segmented Bar */}
            <InsetRow className="grid gap-2.5">
              <span className="text-[0.84375rem] font-medium text-[var(--text-primary)]">
                {t("phoneShortcuts.soundProfile")}
              </span>
              <div
                role="radiogroup"
                aria-label={t("phoneShortcuts.soundProfile")}
                className="grid grid-cols-3 divide-x divide-[var(--divider-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              >
                {ringerModes.map(({ mode, labelKey, Icon }) => {
                  const active = (phone?.ringerMode ?? "NORMAL") === mode;
                  const blockedSilent = mode === "SILENT" && phone && !phone.canModifyDnd;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={!phone || !inputSupported}
                      onClick={() => {
                        if (blockedSilent) {
                          toast.warning(t("phoneShortcuts.dndPermissionNeeded"));
                          return;
                        }
                        void sendPhone({ action: "SET_RINGER_MODE", ringerMode: mode });
                      }}
                      className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 border-0 px-2 text-[0.8125rem] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
                        active
                          ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] font-semibold"
                          : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{t(labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </InsetRow>

            {/* Do Not Disturb */}
            <InsetRow className="grid gap-2.5">
              <Switch
                id="phone-dnd-toggle"
                checked={phone?.dndEnabled ?? false}
                disabled={!phone || !phone.canModifyDnd || !inputSupported}
                label={t("phoneShortcuts.dndLabel")}
                description={t(phone?.canModifyDnd === false ? "phoneShortcuts.dndPermissionNeeded" : "phoneShortcuts.dndHint")}
                onChange={(enabled) => void sendPhone({ action: "SET_DND", enabled })}
              />
              {phone && !phone.canModifyDnd && (
                <BreadcrumbPath
                  prefix={t("media.androidPathPrefix")}
                  segments={[
                    t("media.androidPathSettings"),
                    t("phoneShortcuts.pathApps"),
                    t("phoneShortcuts.pathSpecialAccess"),
                    t("phoneShortcuts.pathDndAccess"),
                    t("brand"),
                  ]}
                />
              )}
            </InsetRow>

            {/* Flashlight */}
            <InsetRow>
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Flashlight
                    size={16}
                    strokeWidth={1.75}
                    aria-hidden="true"
                    className={phone?.flashlightOn ? "text-[var(--accent-primary)]" : "text-[var(--text-muted)]"}
                  />
                  <div className="min-w-0">
                    <span className="block text-[0.875rem] font-medium text-[var(--text-primary)]">
                      {t("phoneShortcuts.flashlightLabel")}
                    </span>
                    <span className="block text-[0.78125rem] text-[var(--text-secondary)]">
                      {t(phone?.flashlightOn ? "phoneShortcuts.flashlightOn" : "phoneShortcuts.flashlightOff")}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={phone?.flashlightOn ?? false}
                  aria-label={t("phoneShortcuts.flashlightLabel")}
                  disabled={!phone || !inputSupported}
                  className="vault-switch-track"
                  onClick={() =>
                    void sendPhone({ action: "TOGGLE_FLASHLIGHT", enabled: !(phone?.flashlightOn ?? false) })
                  }
                >
                  <span className="vault-switch-thumb" aria-hidden="true" />
                </button>
              </div>
            </InsetRow>

            {/* Screen Brightness */}
            <InsetRow className="grid gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sun size={15} strokeWidth={1.75} aria-hidden="true" className="text-[var(--text-muted)]" />
                  <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                    {t("phoneShortcuts.brightnessLabel")}
                  </span>
                </div>
                <span className="font-tabular text-[0.78125rem] font-medium text-[var(--text-secondary)]">
                  {Math.round(brightness)}%
                </span>
              </div>

              {phone && !phone.canModifyBrightness ? (
                <div className="grid gap-2">
                  <p className="m-0 text-[0.78125rem] text-[var(--status-warning)]">
                    {t("phoneShortcuts.brightnessPermissionNeeded")}
                  </p>
                  <BreadcrumbPath
                    prefix={t("media.androidPathPrefix")}
                    segments={[
                      t("media.androidPathSettings"),
                      t("phoneShortcuts.pathApps"),
                      t("phoneShortcuts.pathSpecialAccess"),
                      t("phoneShortcuts.pathModifySettings"),
                      t("brand"),
                    ]}
                  />
                </div>
              ) : (
                <>
                  <Slider
                    value={brightness}
                    min={5}
                    max={100}
                    disabled={!phone || !inputSupported}
                    ariaLabel={t("phoneShortcuts.brightnessLabel")}
                    onDragStart={() => {
                      draggingRef.current = true;
                    }}
                    onChange={(next) => {
                      setBrightness(next);
                      const now = Date.now();
                      if (now - lastSentAtRef.current >= BRIGHTNESS_THROTTLE_MS) {
                        lastSentAtRef.current = now;
                        void sendPhone({ action: "SET_BRIGHTNESS", percent: Math.round(next) });
                      }
                    }}
                    onCommit={(finalVal) => {
                      draggingRef.current = false;
                      ignoreUntilRef.current = Date.now() + BRIGHTNESS_LOCK_MS;
                      setBrightness(finalVal);
                      void sendPhone({ action: "SET_BRIGHTNESS", percent: Math.round(finalVal) });
                    }}
                  />
                  <div className="flex items-center gap-2">
                    {([20, 60, 100] as const).map((preset) => (
                      <Button
                        key={preset}
                        variant="ghost"
                        size="sm"
                        disabled={!phone || !inputSupported}
                        onClick={() => {
                          ignoreUntilRef.current = Date.now() + BRIGHTNESS_LOCK_MS;
                          setBrightness(preset);
                          void sendPhone({ action: "SET_BRIGHTNESS", percent: preset });
                        }}
                      >
                        <span className="font-tabular">{preset}%</span>
                      </Button>
                    ))}
                  </div>
                </>
              )}
            </InsetRow>

            {/* Keep Screen On */}
            <InsetRow>
              <Switch
                id="phone-keep-screen-on"
                checked={phone?.keepScreenOn ?? false}
                disabled={!phone || !inputSupported}
                label={t("phoneShortcuts.keepScreenOnLabel")}
                description={t("phoneShortcuts.keepScreenOnHint")}
                onChange={(enabled) => void sendPhone({ action: "SET_KEEP_SCREEN_ON", enabled })}
              />
            </InsetRow>

            {/* Find Phone */}
            <InsetRow className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="m-0 text-[0.875rem] font-medium text-[var(--text-primary)]">
                  {t("phase3.findPhone")}
                </p>
                <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                  {t("phoneShortcuts.findPhoneHint")}
                </p>
              </div>
              <Button
                variant={isRinging ? "primary" : "secondary"}
                size="sm"
                disabled={!ringSupported || pending}
                onClick={() => void toggleRing()}
              >
                <BellRing size={14} strokeWidth={1.75} aria-hidden="true" />
                {t(isRinging ? "phase3.stopRing" : "phoneShortcuts.ringNow")}
              </Button>
            </InsetRow>
          </InsetGroup>
        </section>

        {/* Right Column: Communication, Apps & PC Sleep Timer */}
        <div className="grid gap-6 lg:col-span-6">
          <section aria-label={t("phoneShortcuts.commsTitle")} data-bento-card="">
            <SectionHeading
              title={t("phoneShortcuts.commsTitle")}
              icon={<Phone size={16} strokeWidth={1.75} />}
            />
            <InsetGroup>
              {/* Click-to-Dial */}
              <InsetRow>
                <form className="grid gap-2.5" noValidate onSubmit={(event) => void handleDialSubmit(event)}>
                  <label htmlFor="phone-dial-input" className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                    {t("phoneShortcuts.dialTitle")}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <Input
                      id="phone-dial-input"
                      type="tel"
                      autoComplete="off"
                      maxLength={24}
                      value={dialInput}
                      disabled={!inputSupported}
                      placeholder={t("phoneShortcuts.dialPlaceholder")}
                      leadingIcon={<Phone size={15} strokeWidth={1.75} />}
                      error={dialError}
                      shakeKey={dialShake}
                      className="font-tabular flex-1"
                      onChange={(event) => {
                        setDialInput(event.currentTarget.value);
                        if (dialError) setDialError(undefined);
                      }}
                    />
                    <Button
                      variant="primary"
                      type="submit"
                      disabled={!inputSupported}
                      className="sm:h-[2.45rem]"
                    >
                      {t("phoneShortcuts.dialAction")}
                    </Button>
                  </div>
                </form>
              </InsetRow>

              {/* Safe App Launcher on Phone */}
              <InsetRow className="grid gap-2.5">
                <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">
                  {t("phoneShortcuts.openAppTitle")}
                </span>
                <div className="flex flex-wrap gap-2">
                  {phoneApps.map(({ key, labelKey, Icon }) => (
                    <Button
                      key={key}
                      variant="secondary"
                      size="sm"
                      disabled={!inputSupported}
                      onClick={() =>
                        void sendPhone({ action: "OPEN_PHONE_APP", appKey: key }, "phoneShortcuts.appOpened")
                      }
                    >
                      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                      {t(labelKey)}
                    </Button>
                  ))}
                </div>
              </InsetRow>
            </InsetGroup>
          </section>

          {sleepTimerSection}
        </div>
      </div>
    </div>
  );
}
