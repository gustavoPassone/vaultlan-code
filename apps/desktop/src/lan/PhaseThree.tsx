import { useGSAP } from "@gsap/react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import gsap from "gsap";
import { FileUp, FolderOpen, HardDrive, Lock, ShieldCheck, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Select, Switch, useToast } from "../components/ui";
import { errorKey, type Snapshot } from "./api";

gsap.registerPlugin(useGSAP);

export interface ControlsState {
  autoLock: boolean;
  grace: number;
  input: boolean;
  ringing: boolean;
}

interface Transfer {
  id: string;
  name: string;
  size: number;
  bytes: number;
  bytesPerSecond: number;
  sending: boolean;
  stage: "waiting" | "active" | "paused" | "complete" | "failed" | "cancelled";
  error: string | null;
}

export function useControls() {
  const [state, setState] = useState<ControlsState>();
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    let revision = 0;
    let dispose: (() => void) | undefined;
    void (async () => {
      dispose = await listen<ControlsState>("lan:controls", ({ payload }) => {
        revision++;
        if (alive) setState(payload);
      });
      if (!alive) {
        dispose();
        return;
      }
      const request = revision;
      const value = await invoke<ControlsState>("controls_state");
      if (alive && request === revision) setState(value);
    })().catch(() => {});
    return () => {
      alive = false;
      dispose?.();
    };
  }, []);
  return state;
}

function useTransfers() {
  const [rows, setRows] = useState<Transfer[]>([]);
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    const stops: (() => void)[] = [];
    const register = (dispose: () => void) => {
      if (alive) stops.push(dispose);
      else dispose();
    };
    const changes = new Map<string, Transfer | null>();
    void (async () => {
      register(
        await listen<Transfer>("lan:transfer", ({ payload }) => {
          if (!alive) return;
          changes.set(payload.id, payload);
          setRows((current) =>
            current.some((record) => record.id === payload.id)
              ? current.map((record) => (record.id === payload.id ? payload : record))
              : [...current, payload],
          );
        }),
      );
      register(
        await listen<string>("lan:transfer-removed", ({ payload }) => {
          if (!alive) return;
          changes.set(payload, null);
          setRows((current) => current.filter((record) => record.id !== payload));
        }),
      );
      if (!alive) return;
      const initial = await invoke<Transfer[]>("transfer_list");
      if (!alive) return;
      const merged = new Map(initial.map((item) => [item.id, item]));
      for (const [id, item] of changes) {
        if (item) merged.set(id, item);
        else merged.delete(id);
      }
      setRows([...merged.values()]);
    })().catch(() => {});
    return () => {
      alive = false;
      stops.forEach((stop) => stop());
    };
  }, []);
  return rows;
}

function useAction() {
  const { t } = useTranslation();
  const toast = useToast();
  const [working, setWorking] = useState(false);
  const busy = useRef(false);

  const run = useCallback(
    async <T = void,>(name: string, args?: Record<string, unknown>, successKey?: string) => {
      if (busy.current) return undefined;
      busy.current = true;
      setWorking(true);
      try {
        const result = await invoke<T>(name, args);
        if (successKey) toast.success(t(successKey));
        return result;
      } catch (failure) {
        toast.error(t(errorKey(failure)));
        return undefined;
      } finally {
        setWorking(false);
        busy.current = false;
      }
    },
    [t, toast],
  );

  return { run, working };
}

function formatBytes(value: number, language?: string) {
  const unit = value >= 1e9 ? "gigabyte" : value >= 1e6 ? "megabyte" : value >= 1e3 ? "kilobyte" : "byte";
  const divisor = value >= 1e9 ? 1e9 : value >= 1e6 ? 1e6 : value >= 1e3 ? 1e3 : 1;
  return new Intl.NumberFormat(language, {
    style: "unit",
    unit,
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(value / divisor);
}

export function DesktopTransfers({ snapshot }: { snapshot: Snapshot }) {
  const { t, i18n } = useTranslation();
  const rows = useTransfers();
  const { run, working } = useAction();
  const supported = snapshot.deviceStatus?.features?.includes("transfer") ?? false;
  const dropContainerRef = useRef<HTMLDivElement>(null);
  const dropIconRef = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  const [dropPulse, setDropPulse] = useState(0);
  const submit = useRef({ supported, working, run });
  useEffect(() => {
    submit.current = { supported, working, run };
  }, [supported, working, run]);

  useEffect(() => {
    if (!isTauri()) return;
    let enabled = true;
    let dispose: (() => void) | undefined;
    void getCurrentWebview()
      .onDragDropEvent(({ payload }) => {
        if (!enabled) return;
        if (payload.type === "leave") {
          setHover(false);
          return;
        }
        const bounds = dropContainerRef.current?.getBoundingClientRect();
        const x = payload.position.x / window.devicePixelRatio;
        const y = payload.position.y / window.devicePixelRatio;
        const within = !!bounds && bounds.left <= x && bounds.right >= x && bounds.top <= y && bounds.bottom >= y;
        const available = submit.current.supported && !submit.current.working && within;
        setHover(available && payload.type !== "drop");
        if (payload.type === "drop" && available) {
          setDropPulse((count) => count + 1);
          const paths = payload.paths.slice(0, 12);
          void (async () => {
            for (const path of paths) await submit.current.run("transfer_send", { path });
          })();
        }
      })
      .then((stop) => {
        if (enabled) dispose = stop;
        else stop();
      })
      .catch(() => {});
    return () => {
      enabled = false;
      dispose?.();
    };
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (dropContainerRef.current) {
          gsap.to(dropContainerRef.current, {
            scale: hover && supported ? 1.01 : 1,
            duration: 0.18,
            ease: "power3.out",
          });
        }
        if (dropIconRef.current) {
          gsap.to(dropIconRef.current, {
            y: hover && supported ? -3 : 0,
            duration: 0.2,
            ease: "power3.out",
          });
        }
      });
      return () => mm.revert();
    },
    { scope: dropContainerRef, dependencies: [hover, supported] },
  );

  useGSAP(
    () => {
      if (!dropPulse || !dropContainerRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          dropContainerRef.current,
          { scale: 0.985 },
          { scale: 1, duration: 0.24, ease: "power3.out", clearProps: "scale" },
        );
      });
      return () => mm.revert();
    },
    { scope: dropContainerRef, dependencies: [dropPulse] },
  );

  return (
    <Card
      title={t("phase3.files")}
      description={t("ui.transfersSubtitle")}
      icon={<FileUp size={17} strokeWidth={1.75} />}
      action={
        <Button
          variant="ghost"
          size="sm"
          disabled={working}
          onClick={() => void run("transfer_open_folder")}
        >
          <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
          {t("phase3.openFolder")}
        </Button>
      }
      aria-label={t("phase3.files")}
    >
      <div ref={dropContainerRef} className="vault-dropzone" data-hover={hover && supported}>
        <div className="flex flex-col items-center gap-2.5 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <div className="flex items-center gap-3">
            <span
              ref={dropIconRef}
              aria-hidden="true"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                hover && supported
                  ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              <Upload size={18} strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="m-0 text-[0.875rem] font-semibold text-[var(--text-primary)]">
                {t(hover && supported ? "ui.dropzoneActive" : "ui.dropzoneTitle")}
              </p>
              <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                {t(supported ? "phase3.drop" : "phase3.offline")}
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={!supported || working}
            onClick={() => void run("transfer_pick")}
          >
            <FileUp size={14} strokeWidth={1.75} aria-hidden="true" />
            {t(working ? "phase3.preparing" : "phase3.pick")}
          </Button>
        </div>
      </div>

      {rows.length > 0 && (
        <ul className="mt-3.5 grid list-none gap-2.5 p-0">
          {rows.map((row) => {
            const fraction = row.stage === "complete" ? 1 : row.size ? Math.min(1, row.bytes / row.size) : 0;
            const percent = Math.floor(fraction * 100);
            const stage = row.stage === "active" ? (row.sending ? "sending" : "receiving") : row.stage;
            const stateKey =
              row.error === "INSUFFICIENT_STORAGE"
                ? "phase3.space"
                : row.error === "INTEGRITY"
                  ? "phase3.integrity"
                  : `phase3.${stage}`;
            const tone =
              row.stage === "complete"
                ? "connected"
                : row.stage === "failed"
                  ? "danger"
                  : row.stage === "paused"
                    ? "warning"
                    : row.stage === "active"
                      ? "accent"
                      : "neutral";

            return (
              <li
                key={row.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="min-w-0 flex-1 truncate text-[0.84375rem] font-semibold text-[var(--text-primary)]">
                    {row.name}
                  </strong>
                  <Badge variant={tone}>{t(stateKey)}</Badge>
                </div>

                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-active)]"
                  role="progressbar"
                  aria-label={row.name}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <div
                    className="h-full origin-left rounded-full transition-transform duration-200 ease-out"
                    style={{
                      transform: `scaleX(${fraction})`,
                      background:
                        row.stage === "complete"
                          ? "var(--status-connected)"
                          : row.stage === "failed"
                            ? "var(--status-error)"
                            : "var(--accent-primary)",
                    }}
                  />
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-tabular text-[0.75rem] text-[var(--text-secondary)]">
                    {t("phase3.amount", {
                      current: formatBytes(row.bytes, i18n.resolvedLanguage),
                      total: formatBytes(row.size, i18n.resolvedLanguage),
                    })}
                    {row.bytesPerSecond > 0 &&
                      t("phase3.rate", { rate: formatBytes(row.bytesPerSecond, i18n.resolvedLanguage) })}
                  </span>
                  {row.stage === "complete" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={working}
                      onClick={() => void run("transfer_reveal", { id: row.id })}
                    >
                      <FolderOpen size={13} strokeWidth={1.75} aria-hidden="true" />
                      {t("phase3.reveal")}
                    </Button>
                  ) : (
                    ["waiting", "active", "paused"].includes(row.stage) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={working}
                        onClick={() => void run("transfer_cancel", { id: row.id })}
                      >
                        <X size={13} strokeWidth={1.75} aria-hidden="true" />
                        {t("lan.cancel")}
                      </Button>
                    )
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function DesktopTransferSettings({ controls }: { controls?: ControlsState }) {
  const { t } = useTranslation();
  const { run, working } = useAction();
  const [folder, setFolder] = useState<string>();

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    void invoke<string>("transfer_folder")
      .then((path) => {
        if (alive) setFolder(path);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <Card
        title={t("phase3.receiveFolder")}
        description={t("ui.settingsStorageSubtitle")}
        icon={<HardDrive size={17} strokeWidth={1.75} />}
        aria-label={t("phase3.receiveFolder")}
      >
        {folder && (
          <div className="mb-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-tabular text-[0.8125rem] break-all text-[var(--text-primary)]">
            {folder}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!folder || working}
            onClick={() => void run("transfer_open_folder")}
          >
            <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
            {t("phase3.openFolder")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!folder || working}
            onClick={() =>
              void run<string>("transfer_choose_folder", undefined, "ui.folderUpdated").then((next) => {
                if (next) setFolder(next);
              })
            }
          >
            {t("phase3.changeFolder")}
          </Button>
        </div>
      </Card>

      <Card
        title={t("phase3.proximity")}
        description={t("ui.settingsProximitySubtitle")}
        icon={<Lock size={17} strokeWidth={1.75} />}
        aria-label={t("phase3.proximity")}
      >
        <div className="grid gap-3">
          <Switch
            checked={controls?.autoLock ?? false}
            disabled={!controls || working}
            label={t("phase3.lockWhenAway")}
            onChange={(enabled) => {
              if (!controls) return;
              void run("auto_lock_preferences", { enabled, grace: controls.grace }, "ui.settingsSaved");
            }}
          />
          <Select
            label={t("phase3.grace")}
            value={controls?.grace ?? 60}
            disabled={!controls?.autoLock || working}
            className="max-w-xs"
            onChange={(event) => {
              void run(
                "auto_lock_preferences",
                { enabled: true, grace: Number(event.currentTarget.value) },
                "ui.settingsSaved",
              );
            }}
          >
            {[30, 60, 180, 300].map((value) => (
              <option key={value} value={value}>
                {t(`phase3.grace${value}`)}
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-2 text-[0.78125rem] text-[var(--text-secondary)]">
            <ShieldCheck size={14} strokeWidth={1.75} className="shrink-0 text-[var(--status-connected)]" aria-hidden="true" />
            <span>{t("tray.lockWarning")}</span>
          </div>
        </div>
      </Card>
    </>
  );
}
