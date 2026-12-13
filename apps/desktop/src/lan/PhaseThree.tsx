import { useGSAP } from "@gsap/react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import gsap from "gsap";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  FileUp,
  FolderOpen,
  HardDrive,
  List,
  Lock,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Input,
  InsetGroup,
  InsetRow,
  Modal,
  SectionHeading,
  Select,
  Switch,
  useToast,
} from "../components/ui";
import { errorKey, type Snapshot } from "./api";

gsap.registerPlugin(useGSAP);

export interface ControlsState {
  autoLock: boolean;
  grace: number;
  input: boolean;
  ringing: boolean;
}

export interface Transfer {
  id: string;
  name: string;
  size: number;
  bytes: number;
  bytesPerSecond: number;
  sending: boolean;
  stage: "waiting" | "active" | "paused" | "complete" | "failed" | "cancelled";
  error: string | null;
  updatedAt?: number;
}

function sortTransfers(rows: Transfer[]): Transfer[] {
  return [...rows].sort((a, b) => {
    const aActive = a.stage === "waiting" || a.stage === "active" || a.stage === "paused" ? 1 : 0;
    const bActive = b.stage === "waiting" || b.stage === "active" || b.stage === "paused" ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;
    const timeDiff = (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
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

export function useTransfers() {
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
            sortTransfers(
              current.some((record) => record.id === payload.id)
                ? current.map((record) => (record.id === payload.id ? payload : record))
                : [...current, payload],
            ),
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
      setRows(sortTransfers([...merged.values()]));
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

/**
 * Single reusable TransferItemRow shared by both Dashboard (max 2) and TransfersModal (all).
 */
export function TransferItemRow({
  row,
  working,
  onReveal,
  onCancel,
}: {
  row: Transfer;
  working: boolean;
  onReveal: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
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
    <InsetRow>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          >
            {row.sending ? (
              <ArrowUpFromLine size={13} strokeWidth={1.75} />
            ) : (
              <ArrowDownToLine size={13} strokeWidth={1.75} />
            )}
          </span>
          <strong className="min-w-0 flex-1 truncate text-[0.84375rem] font-semibold text-[var(--text-primary)]">
            {row.name}
          </strong>
        </div>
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
                ? "var(--status-connected-badge-dot)"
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
            variant="ghost"
            size="sm"
            disabled={working}
            onClick={() => onReveal(row.id)}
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
              onClick={() => onCancel(row.id)}
            >
              <X size={13} strokeWidth={1.75} aria-hidden="true" />
              {t("lan.cancel")}
            </Button>
          )
        )}
      </div>
    </InsetRow>
  );
}

function TransfersModal({
  open,
  rows,
  working,
  onClose,
  onReveal,
  onCancel,
  onClearFinished,
}: {
  open: boolean;
  rows: Transfer[];
  working: boolean;
  onClose: () => void;
  onReveal: (id: string) => void;
  onCancel: (id: string) => void;
  onClearFinished: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const hasFinished = rows.some((row) =>
    row.stage === "complete" || row.stage === "failed" || row.stage === "cancelled",
  );

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(trimmed));
  }, [rows, query]);

  return (
    <Modal
      open={open}
      title={t("transfers.allTitle", { count: rows.length })}
      onClose={onClose}
      icon={
        <span
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
        >
          <FileUp size={18} strokeWidth={1.75} />
        </span>
      }
    >
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {rows.length > 4 && (
            <Input
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder={t("transfers.searchPlaceholder")}
              leadingIcon={<Search size={14} strokeWidth={1.75} />}
              className="flex-1"
            />
          )}
          {hasFinished && (
            <Button
              variant="secondary"
              size="sm"
              disabled={working}
              onClick={onClearFinished}
              className="ml-auto"
            >
              <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
              {t("transfers.clearFinished")}
            </Button>
          )}
        </div>

        <div className="max-h-[55vh] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="m-0 py-6 text-center text-[0.84375rem] text-[var(--text-secondary)]">
              {t("transfers.empty")}
            </p>
          ) : (
            <InsetGroup>
              {filtered.map((row) => (
                <TransferItemRow
                  key={row.id}
                  row={row}
                  working={working}
                  onReveal={onReveal}
                  onCancel={onCancel}
                />
              ))}
            </InsetGroup>
          )}
        </div>
      </div>
    </Modal>
  );
}

// Direct Surface Dropzone (NOT a dashed card nested inside an outer card!)
export function DesktopTransfers({ snapshot, rows }: { snapshot: Snapshot; rows: Transfer[] }) {
  const { t } = useTranslation();
  const { run, working } = useAction();
  const supported = snapshot.deviceStatus?.features?.includes("transfer") ?? false;
  const dropContainerRef = useRef<HTMLDivElement>(null);
  const dropIconRef = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  const [dropPulse, setDropPulse] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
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

  const visibleRows = rows.slice(0, 2);
  const handleReveal = (id: string) => {
    void run("transfer_reveal", { id });
  };
  const handleCancel = (id: string) => {
    void run("transfer_cancel", { id });
  };
  const handleClearFinished = () => {
    void run("transfer_clear_finished", undefined, "transfers.cleared");
  };

  return (
    <section aria-label={t("phase3.files")} className="grid gap-3">
      <div>
        <SectionHeading
          title={t("phase3.files")}
          icon={<FileUp size={16} strokeWidth={1.75} />}
          action={
            <Button variant="ghost" size="sm" disabled={working} onClick={() => void run("transfer_open_folder")}>
              <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
              {t("phase3.openFolder")}
            </Button>
          }
        />

        <div ref={dropContainerRef} data-bento-card="" className="vault-dropzone-surface" data-hover={hover && supported}>
          <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <div className="flex items-center gap-3">
              <span
                ref={dropIconRef}
                aria-hidden="true"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hover && supported
                    ? "bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                    : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                <Upload size={18} strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="m-0 text-[0.875rem] font-semibold text-[var(--text-primary)]">
                  {t(hover && supported ? "ui.dropzoneActive" : "ui.dropzoneTitle")}
                </p>
                <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                  {t(supported ? "ui.dropzoneSub" : "phase3.offline")}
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
      </div>

      {visibleRows.length > 0 && (
        <div className="grid gap-2">
          <InsetGroup>
            {visibleRows.map((row) => (
              <TransferItemRow
                key={row.id}
                row={row}
                working={working}
                onReveal={handleReveal}
                onCancel={handleCancel}
              />
            ))}
          </InsetGroup>

          {rows.length > 2 && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" onClick={() => setAllOpen(true)}>
                <List size={14} strokeWidth={1.75} aria-hidden="true" />
                {t("transfers.viewAll", { count: rows.length })}
              </Button>
            </div>
          )}
        </div>
      )}

      <TransfersModal
        open={allOpen}
        rows={rows}
        working={working}
        onClose={() => setAllOpen(false)}
        onReveal={handleReveal}
        onCancel={handleCancel}
        onClearFinished={handleClearFinished}
      />
    </section>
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

  const graceOptions = [30, 60, 180, 300].map((value) => ({
    value: String(value),
    label: t(`phase3.grace${value}`),
  }));

  return (
    <>
      <section aria-label={t("phase3.receiveFolder")}>
        <SectionHeading
          title={t("phase3.receiveFolder")}
          icon={<HardDrive size={16} strokeWidth={1.75} />}
          helpText={t("ui.helpReceiveFolder")}
        />
        <InsetGroup>
          {folder && (
            <InsetRow>
              <span className="font-tabular block break-all text-[0.8125rem] text-[var(--text-secondary)]">
                {folder}
              </span>
            </InsetRow>
          )}
          <InsetRow className="flex flex-wrap items-center gap-2">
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
          </InsetRow>
        </InsetGroup>
      </section>

      <section aria-label={t("phase3.proximity")}>
        <SectionHeading
          title={t("phase3.proximity")}
          icon={<Lock size={16} strokeWidth={1.75} />}
          helpText={t("ui.helpProximity")}
        />
        <InsetGroup>
          <InsetRow>
            <Switch
              checked={controls?.autoLock ?? false}
              disabled={!controls || working}
              label={t("phase3.lockWhenAway")}
              onChange={(enabled) => {
                if (!controls) return;
                void run("auto_lock_preferences", { enabled, grace: controls.grace }, "ui.settingsSaved");
              }}
            />
          </InsetRow>
          <InsetRow className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[0.875rem] font-medium text-[var(--text-primary)]">{t("phase3.grace")}</span>
            <Select
              value={String(controls?.grace ?? 60)}
              disabled={!controls?.autoLock || working}
              options={graceOptions}
              className="w-full sm:w-52"
              onChange={(value) => {
                void run("auto_lock_preferences", { enabled: true, grace: Number(value) }, "ui.settingsSaved");
              }}
            />
          </InsetRow>
        </InsetGroup>
      </section>
    </>
  );
}
