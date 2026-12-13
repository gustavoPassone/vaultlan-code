import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  Barcode,
  Camera,
  Check,
  CircleDot,
  Copy,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Link2,
  Mic,
  Music2,
  Pencil,
  Plus,
  Save,
  ScanLine,
  ScrollText,
  Send,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  ConfirmModal,
  Input,
  InsetGroup,
  InsetRow,
  Modal,
  SectionHeading,
  Select,
  Slider,
  Switch,
  useToast,
  type SelectOption,
} from "../components/ui";
import { errorKey, type Snapshot } from "./api";
import type { ControlsState } from "./PhaseThree";

export type ScanMode = "DOCUMENT" | "PHOTO";
export type BarcodeMode = "copy_only" | "auto_type";
export type BarcodeFormat = "QR_CODE" | "ITF" | "EAN_13" | "CODE_128" | "OTHER";
export type MacroModifier = "CTRL" | "SHIFT" | "ALT" | "WIN";
export type MacroIconKey = "record" | "mic" | "camera" | "terminal" | "music" | "folder" | "spark" | "keyboard";

export interface ScanRecord {
  id: string;
  fileName: string;
  path: string;
  copiedToClipboard: boolean;
  width: number;
  height: number;
  receivedAt: number;
  previewDataUrl: string | null;
}

export interface BarcodeRecord {
  id: string;
  value: string;
  format: BarcodeFormat;
  receivedAt: number;
}

export interface TeleprompterDraft {
  title: string;
  script: string;
  fontSizeSp: number;
  autoScrollSpeed: number;
}

export interface CustomMacro {
  id: string;
  label: string;
  icon: MacroIconKey;
  modifiers: MacroModifier[];
  key: string;
}

export interface ToolsView {
  lastScan: ScanRecord | null;
  barcodeMode: BarcodeMode;
  barcodePressEnter: boolean;
  barcodeHistory: BarcodeRecord[];
  teleprompter: TeleprompterDraft;
  customMacros: CustomMacro[];
}

type ToolPane = "scanner" | "barcode" | "teleprompter" | "macros";

const MAX_CUSTOM_MACROS = 8;
const MAX_SCRIPT_CHARS = 12000;

const ALLOWED_KEYS: string[] = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
  ..."0123456789".split(""),
  "F1",
  "F2",
  "F3",
  "F4",
  "F5",
  "F6",
  "F7",
  "F8",
  "F9",
  "F10",
  "F11",
  "F12",
  "SPACE",
  "ENTER",
  "TAB",
  "ESC",
  "UP",
  "DOWN",
  "LEFT",
  "RIGHT",
  "HOME",
  "END",
  "PAGE_UP",
  "PAGE_DOWN",
  "INSERT",
  "DELETE",
];

const MACRO_ICONS: { key: MacroIconKey; Icon: typeof CircleDot }[] = [
  { key: "record", Icon: CircleDot },
  { key: "mic", Icon: Mic },
  { key: "camera", Icon: Camera },
  { key: "terminal", Icon: Terminal },
  { key: "music", Icon: Music2 },
  { key: "folder", Icon: Folder },
  { key: "spark", Icon: Sparkles },
  { key: "keyboard", Icon: Keyboard },
];

const ALL_MODIFIERS: { value: MacroModifier; label: string }[] = [
  { value: "CTRL", label: "Ctrl" },
  { value: "SHIFT", label: "Shift" },
  { value: "ALT", label: "Alt" },
  { value: "WIN", label: "Win" },
];

function formatModifier(m: MacroModifier): string {
  switch (m) {
    case "CTRL":
      return "Ctrl";
    case "SHIFT":
      return "Shift";
    case "ALT":
      return "Alt";
    case "WIN":
      return "Win";
  }
}

function macroIconComponent(icon: string) {
  return MACRO_ICONS.find((entry) => entry.key === icon)?.Icon ?? Sparkles;
}

const initialTools: ToolsView = {
  lastScan: null,
  barcodeMode: "copy_only",
  barcodePressEnter: false,
  barcodeHistory: [],
  teleprompter: { title: "", script: "", fontSizeSp: 24, autoScrollSpeed: 2 },
  customMacros: [],
};

export function useToolsState() {
  const [tools, setTools] = useState<ToolsView>(initialTools);

  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    let updated = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      dispose = await listen<ToolsView>("lan:tools-changed", ({ payload }) => {
        updated = true;
        if (alive) setTools(payload);
      });
      if (!alive) {
        dispose();
        return;
      }
      const initial = await invoke<ToolsView>("get_tools_state");
      if (alive && !updated) setTools(initial);
    })().catch(() => {});

    return () => {
      alive = false;
      dispose?.();
    };
  }, []);

  return tools;
}

export function ToolsScreen({
  snapshot,
  controls,
  onOpenPairing,
}: {
  snapshot: Snapshot;
  controls?: ControlsState;
  onOpenPairing: () => void;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const tools = useToolsState();
  const [pane, setPane] = useState<ToolPane>("scanner");

  const connected = snapshot.phase === "connected" && !!snapshot.peer;
  const features = snapshot.deviceStatus?.features ?? [];
  const transferSupported = connected && features.includes("transfer");
  const inputSupported = connected && features.includes("input");

  // Scanner state
  const [scanMode, setScanMode] = useState<ScanMode>("DOCUMENT");
  const [scanCopy, setScanCopy] = useState(true);
  const [scanBusy, setScanBusy] = useState(false);

  // Barcode state
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [copiedBarcodeId, setCopiedBarcodeId] = useState<string | null>(null);

  // Teleprompter draft editor state (synced from loaded saved draft on first mount)
  const [tpTitle, setTpTitle] = useState("");
  const [tpScript, setTpScript] = useState("");
  const [tpFontSize, setTpFontSize] = useState(24);
  const [tpSpeed, setTpSpeed] = useState(2);
  const [tpInitialized, setTpInitialized] = useState(false);
  const [tpBusy, setTpBusy] = useState(false);

  useEffect(() => {
    if (!tpInitialized && (tools.teleprompter.title || tools.teleprompter.script || tools.teleprompter.fontSizeSp !== 24)) {
      setTpTitle(tools.teleprompter.title);
      setTpScript(tools.teleprompter.script);
      setTpFontSize(tools.teleprompter.fontSizeSp);
      setTpSpeed(tools.teleprompter.autoScrollSpeed);
      setTpInitialized(true);
    }
  }, [tools.teleprompter, tpInitialized]);

  // Custom Macros modal editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [macroLabel, setMacroLabel] = useState("");
  const [macroIcon, setMacroIcon] = useState<MacroIconKey>("record");
  const [macroMods, setMacroMods] = useState<MacroModifier[]>(["CTRL", "ALT"]);
  const [macroKey, setMacroKey] = useState("R");
  const [macroLabelError, setMacroLabelError] = useState<string>();
  const [macroShake, setMacroShake] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<CustomMacro | null>(null);
  const [macroBusy, setMacroBusy] = useState(false);

  const timeFormatter = useMemo(
    () => new Intl.DateTimeFormat(i18n.resolvedLanguage, { timeStyle: "short" }),
    [i18n.resolvedLanguage],
  );

  const keyOptions: SelectOption[] = useMemo(
    () => ALLOWED_KEYS.map((k) => ({ value: k, label: k.replace("_", " ") })),
    [],
  );

  const navItems: { id: ToolPane; labelKey: string; Icon: typeof ScanLine; badge?: string }[] = [
    { id: "scanner", labelKey: "tools.navScanner", Icon: ScanLine },
    {
      id: "barcode",
      labelKey: "tools.navBarcode",
      Icon: Barcode,
      badge: tools.barcodeHistory.length > 0 ? String(tools.barcodeHistory.length) : undefined,
    },
    { id: "teleprompter", labelKey: "tools.navTeleprompter", Icon: ScrollText },
    {
      id: "macros",
      labelKey: "tools.navMacros",
      Icon: Keyboard,
      badge: `${tools.customMacros.length}/${MAX_CUSTOM_MACROS}`,
    },
  ];

  async function handleRequestScan() {
    if (!isTauri() || !transferSupported || scanBusy) return;
    setScanBusy(true);
    try {
      await invoke("request_phone_scan", { mode: scanMode, copyToClipboard: scanCopy });
      toast.info(t("tools.scanner.requested"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setScanBusy(false);
    }
  }

  async function handleRecopyScan() {
    if (!isTauri()) return;
    try {
      await invoke("recopy_last_scan");
      toast.success(t("tools.scanner.recopied"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleOpenScansFolder() {
    if (!isTauri()) return;
    try {
      await invoke("open_scans_folder");
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleRequestBarcode() {
    if (!isTauri() || !inputSupported || barcodeBusy) return;
    setBarcodeBusy(true);
    try {
      await invoke("request_phone_barcode");
      toast.info(t("tools.barcode.requested"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setBarcodeBusy(false);
    }
  }

  async function handleBarcodePrefs(mode: BarcodeMode, pressEnter: boolean) {
    if (!isTauri()) return;
    try {
      await invoke("set_barcode_preferences", { mode, pressEnter });
      toast.success(t("ui.settingsSaved"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleCopyBarcode(id: string) {
    if (!isTauri()) return;
    try {
      await invoke("copy_barcode_entry", { id });
      setCopiedBarcodeId(id);
      toast.success(t("tools.barcode.copied"));
      window.setTimeout(() => {
        setCopiedBarcodeId((cur) => (cur === id ? null : cur));
      }, 1800);
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleClearBarcodes() {
    if (!isTauri()) return;
    try {
      await invoke("clear_barcode_history");
      toast.info(t("tools.barcode.cleared"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    }
  }

  async function handleTeleprompterSave(sendToPhone: boolean) {
    if (!isTauri() || tpBusy) return;
    if (sendToPhone && !tpScript.trim()) {
      toast.warning(t("tools.teleprompter.emptyWarning"));
      return;
    }
    setTpBusy(true);
    try {
      await invoke("save_teleprompter_script", {
        draft: {
          title: tpTitle,
          script: tpScript,
          fontSizeSp: tpFontSize,
          autoScrollSpeed: tpSpeed,
        },
        sendToPhone,
      });
      setTpInitialized(true);
      toast.success(t(sendToPhone ? "tools.teleprompter.sent" : "tools.teleprompter.saved"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setTpBusy(false);
    }
  }

  function openNewMacro() {
    setEditingId(null);
    setMacroLabel("");
    setMacroIcon("record");
    setMacroMods(["CTRL", "ALT"]);
    setMacroKey("R");
    setMacroLabelError(undefined);
    setEditorOpen(true);
  }

  function openEditMacro(macro: CustomMacro) {
    setEditingId(macro.id);
    setMacroLabel(macro.label);
    setMacroIcon(macro.icon);
    setMacroMods(macro.modifiers);
    setMacroKey(macro.key);
    setMacroLabelError(undefined);
    setEditorOpen(true);
  }

  function toggleModifier(mod: MacroModifier) {
    setMacroMods((current) =>
      current.includes(mod) ? current.filter((m) => m !== mod) : [...current, mod],
    );
  }

  async function handleSaveMacro(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = macroLabel.trim();
    if (!trimmed || trimmed.length > 36) {
      setMacroLabelError(t("tools.macros.labelInvalid"));
      setMacroShake((v) => v + 1);
      return;
    }
    if (!isTauri() || macroBusy) return;
    setMacroBusy(true);
    try {
      const nextItem: CustomMacro = {
        id: editingId ?? crypto.randomUUID(),
        label: trimmed,
        icon: macroIcon,
        modifiers: macroMods,
        key: macroKey,
      };
      const updated = editingId
        ? tools.customMacros.map((item) => (item.id === editingId ? nextItem : item))
        : [...tools.customMacros, nextItem];
      await invoke("save_custom_macros", { macros: updated });
      setEditorOpen(false);
      toast.success(t("tools.macros.saved"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setMacroBusy(false);
    }
  }

  async function handleDeleteMacro(macro: CustomMacro) {
    if (!isTauri() || macroBusy) return;
    setMacroBusy(true);
    try {
      const updated = tools.customMacros.filter((item) => item.id !== macro.id);
      await invoke("save_custom_macros", { macros: updated });
      setDeleteTarget(null);
      toast.info(t("tools.macros.deleted"));
    } catch (err) {
      toast.error(t(errorKey(err)));
    } finally {
      setMacroBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[224px_minmax(0,1fr)]">
      {/* Master Left Rail — clean borderless list on desktop, horizontal pills on narrow viewports */}
      <nav
        aria-label={t("sections.tools.title")}
        className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:border-r lg:border-[var(--divider-subtle)] lg:pr-4 lg:pb-0"
      >
        {navItems.map(({ id, labelKey, Icon, badge }) => {
          const active = pane === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setPane(id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[0.84375rem] transition-colors duration-150 ${
                active
                  ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                  : "border-transparent bg-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{t(labelKey)}</span>
              {badge && (
                <span className="font-tabular text-[0.71875rem] opacity-80">{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right Detail Workspace — zero card-in-card soup */}
      <div className="grid min-w-0 gap-6">
        {!connected && (pane === "scanner" || pane === "barcode") && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <span className="text-[0.84375rem] text-[var(--text-secondary)]">
              {t("tools.connectHint")}
            </span>
            <Button variant="primary" size="sm" onClick={onOpenPairing}>
              <Link2 size={14} strokeWidth={1.75} aria-hidden="true" />
              {t("ui.goToPairing")}
            </Button>
          </div>
        )}

        {/* PANE 1: Scanner -> Ctrl+V */}
        {pane === "scanner" && (
          <div className="grid gap-6">
            <section aria-label={t("tools.scanner.title")}>
              <SectionHeading
                title={t("tools.scanner.title")}
                icon={<ScanLine size={16} strokeWidth={1.75} />}
              />
              <InsetGroup>
                <InsetRow className="grid gap-2.5">
                  <span className="text-[0.84375rem] font-medium text-[var(--text-primary)]">
                    {t("tools.scanner.modeLabel")}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t("tools.scanner.modeLabel")}
                    className="grid grid-cols-2 divide-x divide-[var(--divider-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    {(
                      [
                        { value: "DOCUMENT", labelKey: "tools.scanner.modeDocument", Icon: FileText },
                        { value: "PHOTO", labelKey: "tools.scanner.modePhoto", Icon: ImageIcon },
                      ] as const
                    ).map(({ value, labelKey, Icon }) => {
                      const active = scanMode === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setScanMode(value)}
                          className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-2 border-0 px-3 text-[0.8125rem] transition-colors duration-150 ${
                            active
                              ? "bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                              : "bg-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>{t(labelKey)}</span>
                        </button>
                      );
                    })}
                  </div>
                </InsetRow>

                <InsetRow>
                  <Switch
                    id="scan-copy-clipboard"
                    checked={scanCopy}
                    label={t("tools.scanner.copyToggle")}
                    description={t("tools.scanner.copyHint")}
                    onChange={setScanCopy}
                  />
                </InsetRow>

                <InsetRow className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="primary"
                    disabled={!transferSupported || scanBusy}
                    onClick={() => void handleRequestScan()}
                  >
                    <Camera size={15} strokeWidth={1.75} aria-hidden="true" />
                    {t("tools.scanner.requestAction")}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void handleOpenScansFolder()}>
                    <FolderOpen size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("tools.scanner.openFolder")}
                  </Button>
                </InsetRow>
              </InsetGroup>
            </section>

            {/* Last received scan preview */}
            <section aria-label={t("tools.scanner.lastCapture")}>
              <SectionHeading
                title={t("tools.scanner.lastCapture")}
                action={
                  tools.lastScan?.copiedToClipboard ? (
                    <Badge variant="connected" dot>
                      {t("tools.scanner.readyCtrlV")}
                    </Badge>
                  ) : undefined
                }
              />
              <InsetGroup>
                {tools.lastScan ? (
                  <>
                    {tools.lastScan.previewDataUrl && (
                      <InsetRow className="flex justify-center bg-[var(--bg-canvas)] py-5">
                        <img
                          src={tools.lastScan.previewDataUrl}
                          alt={tools.lastScan.fileName}
                          className="max-h-[320px] max-w-full rounded-lg border border-[var(--border-subtle)] object-contain"
                        />
                      </InsetRow>
                    )}
                    <InsetRow className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="m-0 truncate text-[0.875rem] font-medium text-[var(--text-primary)]">
                          {tools.lastScan.fileName}
                        </p>
                        <p className="font-tabular mt-0.5 mb-0 text-[0.75rem] text-[var(--text-secondary)]">
                          {tools.lastScan.width > 0
                            ? `${tools.lastScan.width}×${tools.lastScan.height} · ${timeFormatter.format(tools.lastScan.receivedAt)}`
                            : timeFormatter.format(tools.lastScan.receivedAt)}
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => void handleRecopyScan()}>
                        <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
                        {t("tools.scanner.recopyAction")}
                      </Button>
                    </InsetRow>
                  </>
                ) : (
                  <InsetRow className="py-6 text-center">
                    <p className="m-0 text-[0.84375rem] text-[var(--text-secondary)]">
                      {t("tools.scanner.empty")}
                    </p>
                  </InsetRow>
                )}
              </InsetGroup>
            </section>
          </div>
        )}

        {/* PANE 2: Barcode & QR Reader -> PC */}
        {pane === "barcode" && (
          <div className="grid gap-6">
            <section aria-label={t("tools.barcode.title")}>
              <SectionHeading
                title={t("tools.barcode.title")}
                icon={<Barcode size={16} strokeWidth={1.75} />}
              />
              <InsetGroup>
                <InsetRow className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 text-[0.875rem] font-medium text-[var(--text-primary)]">
                      {t("tools.barcode.launchLabel")}
                    </p>
                    <p className="mt-0.5 mb-0 text-[0.78125rem] text-[var(--text-secondary)]">
                      {t("tools.barcode.launchHint")}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!inputSupported || barcodeBusy}
                    onClick={() => void handleRequestBarcode()}
                  >
                    <Barcode size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("tools.barcode.openOnPhone")}
                  </Button>
                </InsetRow>

                <InsetRow className="grid gap-2.5">
                  <span className="text-[0.84375rem] font-medium text-[var(--text-primary)]">
                    {t("tools.barcode.behaviorLabel")}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t("tools.barcode.behaviorLabel")}
                    className="grid grid-cols-1 divide-y divide-[var(--divider-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] sm:grid-cols-2 sm:divide-x sm:divide-y-0"
                  >
                    {(
                      [
                        { value: "copy_only", labelKey: "tools.barcode.modeCopy" },
                        { value: "auto_type", labelKey: "tools.barcode.modeAutoType" },
                      ] as const
                    ).map(({ value, labelKey }) => {
                      const active = tools.barcodeMode === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => void handleBarcodePrefs(value, tools.barcodePressEnter)}
                          className={`flex min-h-[40px] cursor-pointer items-center justify-center border-0 px-3 text-[0.8125rem] transition-colors duration-150 ${
                            active
                              ? "bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                              : "bg-transparent font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {t(labelKey)}
                        </button>
                      );
                    })}
                  </div>
                </InsetRow>

                {tools.barcodeMode === "auto_type" && (
                  <InsetRow className="grid gap-2">
                    <Switch
                      id="barcode-press-enter"
                      checked={tools.barcodePressEnter}
                      label={t("tools.barcode.pressEnter")}
                      description={t("tools.barcode.pressEnterHint")}
                      onChange={(enabled) => void handleBarcodePrefs("auto_type", enabled)}
                    />
                    {controls && !controls.input && (
                      <p className="m-0 text-[0.78125rem] text-[var(--status-warning)]">
                        {t("tools.barcode.remoteOffNote")}
                      </p>
                    )}
                  </InsetRow>
                )}
              </InsetGroup>
            </section>

            {/* Session Scanned Codes History */}
            <section aria-label={t("tools.barcode.historyTitle")}>
              <SectionHeading
                title={t("tools.barcode.historyTitle")}
                action={
                  tools.barcodeHistory.length > 0 ? (
                    <Button variant="ghost" size="sm" onClick={() => void handleClearBarcodes()}>
                      <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                      {t("exchange.clear")}
                    </Button>
                  ) : undefined
                }
              />
              <InsetGroup>
                {tools.barcodeHistory.length === 0 ? (
                  <InsetRow className="py-6 text-center">
                    <p className="m-0 text-[0.84375rem] text-[var(--text-secondary)]">
                      {t("tools.barcode.empty")}
                    </p>
                  </InsetRow>
                ) : (
                  tools.barcodeHistory.map((item) => {
                    const copied = copiedBarcodeId === item.id;
                    return (
                      <InsetRow key={item.id} className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-tabular m-0 break-all text-[0.875rem] font-medium text-[var(--text-primary)]">
                            {item.value}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[0.71875rem] text-[var(--text-muted)]">
                            <span className="font-tabular uppercase">{item.format.replace("_", " ")}</span>
                            <span>·</span>
                            <time className="font-tabular">{timeFormatter.format(item.receivedAt)}</time>
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          data-copied={copied}
                          onClick={() => void handleCopyBarcode(item.id)}
                        >
                          <span className="vault-copy-glyphs">
                            <Copy className="vault-copy-idle" size={14} strokeWidth={1.75} aria-hidden="true" />
                            <Check className="vault-copy-done" size={14} strokeWidth={2} aria-hidden="true" />
                          </span>
                          {copied ? t("lan.copied") : t("tools.barcode.copyAction")}
                        </Button>
                      </InsetRow>
                    );
                  })
                )}
              </InsetGroup>
            </section>
          </div>
        )}

        {/* PANE 3: Teleprompter */}
        {pane === "teleprompter" && (
          <section aria-label={t("tools.teleprompter.title")}>
            <SectionHeading
              title={t("tools.teleprompter.title")}
              icon={<ScrollText size={16} strokeWidth={1.75} />}
            />
            <InsetGroup>
              <InsetRow className="grid gap-3">
                <div className="grid gap-1.5">
                  <label htmlFor="tp-title" className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
                    {t("tools.teleprompter.titleLabel")}
                  </label>
                  <Input
                    id="tp-title"
                    maxLength={120}
                    value={tpTitle}
                    placeholder={t("tools.teleprompter.titlePlaceholder")}
                    onChange={(event) => setTpTitle(event.currentTarget.value)}
                  />
                </div>

                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="tp-script" className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
                      {t("tools.teleprompter.scriptLabel")}
                    </label>
                    <span className="font-tabular text-[0.71875rem] text-[var(--text-muted)]">
                      {tpScript.length} / {MAX_SCRIPT_CHARS}
                    </span>
                  </div>
                  <textarea
                    id="tp-script"
                    rows={10}
                    maxLength={MAX_SCRIPT_CHARS}
                    value={tpScript}
                    placeholder={t("tools.teleprompter.scriptPlaceholder")}
                    onChange={(event) => setTpScript(event.currentTarget.value)}
                    className="w-full resize-y rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 font-[var(--font-sans)] text-[0.90625rem] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </InsetRow>

              <InsetRow className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between text-[0.8125rem]">
                    <span className="font-medium text-[var(--text-primary)]">
                      {t("tools.teleprompter.fontSize")}
                    </span>
                    <span className="font-tabular text-[var(--text-secondary)]">{tpFontSize} sp</span>
                  </div>
                  <Slider
                    value={tpFontSize}
                    min={18}
                    max={36}
                    ariaLabel={t("tools.teleprompter.fontSize")}
                    onChange={(val) => setTpFontSize(Math.round(val))}
                  />
                </div>

                <div className="grid gap-2">
                  <span className="text-[0.8125rem] font-medium text-[var(--text-primary)]">
                    {t("tools.teleprompter.scrollSpeed")}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={t("tools.teleprompter.scrollSpeed")}
                    className="grid grid-cols-5 divide-x divide-[var(--divider-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  >
                    {[1, 2, 3, 4, 5].map((spd) => {
                      const active = tpSpeed === spd;
                      return (
                        <button
                          key={spd}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setTpSpeed(spd)}
                          className={`font-tabular min-h-[34px] cursor-pointer border-0 text-[0.8125rem] transition-colors duration-150 ${
                            active
                              ? "bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                              : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {spd}x
                        </button>
                      );
                    })}
                  </div>
                </div>
              </InsetRow>

              <InsetRow className="flex flex-wrap items-center justify-end gap-2.5">
                <Button
                  variant="secondary"
                  disabled={tpBusy}
                  onClick={() => void handleTeleprompterSave(false)}
                >
                  <Save size={14} strokeWidth={1.75} aria-hidden="true" />
                  {t("tools.teleprompter.saveDraft")}
                </Button>
                <Button
                  variant="primary"
                  disabled={!inputSupported || tpBusy}
                  onClick={() => void handleTeleprompterSave(true)}
                >
                  <Send size={14} strokeWidth={1.75} aria-hidden="true" />
                  {t("tools.teleprompter.sendAction")}
                </Button>
              </InsetRow>
            </InsetGroup>
          </section>
        )}

        {/* PANE 4: Custom Keyboard Macros (Up to 8 Strict-Allowlist) */}
        {pane === "macros" && (
          <section aria-label={t("tools.macros.title")}>
            <SectionHeading
              title={t("tools.macros.title")}
              icon={<Keyboard size={16} strokeWidth={1.75} />}
              action={
                <div className="flex items-center gap-2.5">
                  <span className="font-tabular text-[0.75rem] text-[var(--text-muted)]">
                    {tools.customMacros.length} / {MAX_CUSTOM_MACROS}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={tools.customMacros.length >= MAX_CUSTOM_MACROS}
                    onClick={openNewMacro}
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                    {t("tools.macros.addAction")}
                  </Button>
                </div>
              }
            />
            <InsetGroup>
              {tools.customMacros.length === 0 ? (
                <InsetRow className="grid justify-items-center gap-2 py-8 text-center">
                  <p className="m-0 text-[0.875rem] font-medium text-[var(--text-primary)]">
                    {t("tools.macros.emptyTitle")}
                  </p>
                  <p className="m-0 max-w-md text-[0.8125rem] text-[var(--text-secondary)]">
                    {t("tools.macros.emptyHint")}
                  </p>
                </InsetRow>
              ) : (
                tools.customMacros.map((macro) => {
                  const Icon = macroIconComponent(macro.icon);
                  const combo = [...macro.modifiers.map(formatModifier), macro.key.replace("_", " ")].join(" + ");
                  return (
                    <InsetRow key={macro.id} className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                        >
                          <Icon size={15} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p className="m-0 truncate text-[0.875rem] font-medium text-[var(--text-primary)]">
                            {macro.label}
                          </p>
                          <span className="font-tabular mt-0.5 inline-block text-[0.75rem] text-[var(--text-secondary)]">
                            {combo}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          title={t("tools.macros.editAction")}
                          aria-label={t("tools.macros.editAction")}
                          onClick={() => openEditMacro(macro)}
                        >
                          <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={t("tools.macros.deleteAction")}
                          aria-label={t("tools.macros.deleteAction")}
                          onClick={() => setDeleteTarget(macro)}
                        >
                          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                      </div>
                    </InsetRow>
                  );
                })
              )}
            </InsetGroup>
          </section>
        )}
      </div>

      {/* Create / Edit Custom Macro Modal */}
      <Modal
        open={editorOpen}
        title={t(editingId ? "tools.macros.modalEditTitle" : "tools.macros.modalNewTitle")}
        description={t("tools.macros.modalHint")}
        onClose={() => setEditorOpen(false)}
      >
        <form className="grid gap-4" noValidate onSubmit={(event) => void handleSaveMacro(event)}>
          <div className="grid gap-1.5">
            <label htmlFor="macro-label-input" className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
              {t("tools.macros.labelField")}
            </label>
            <Input
              id="macro-label-input"
              maxLength={36}
              value={macroLabel}
              placeholder={t("tools.macros.labelPlaceholder")}
              error={macroLabelError}
              shakeKey={macroShake}
              onChange={(event) => {
                setMacroLabel(event.currentTarget.value);
                if (macroLabelError) setMacroLabelError(undefined);
              }}
            />
          </div>

          <div className="grid gap-1.5">
            <span className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
              {t("tools.macros.iconField")}
            </span>
            <div className="grid grid-cols-8 gap-1.5">
              {MACRO_ICONS.map(({ key, Icon }) => {
                const active = macroIcon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    aria-label={key}
                    onClick={() => setMacroIcon(key)}
                    className={`flex h-9 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-150 ${
                      active
                        ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-1.5">
            <span className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
              {t("tools.macros.modifiersField")}
            </span>
            <div className="grid grid-cols-4 gap-2">
              {ALL_MODIFIERS.map(({ value, label }) => {
                const active = macroMods.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleModifier(value)}
                    className={`font-tabular min-h-[36px] cursor-pointer rounded-lg border text-[0.8125rem] font-medium transition-colors duration-150 ${
                      active
                        ? "border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-text)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <Select
            label={t("tools.macros.keyField")}
            value={macroKey}
            options={keyOptions}
            onChange={setMacroKey}
          />

          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[0.8125rem]">
            <span className="text-[var(--text-secondary)]">{t("tools.macros.preview")}</span>
            <span className="font-tabular font-semibold text-[var(--text-primary)]">
              {[...macroMods.map(formatModifier), macroKey.replace("_", " ")].join(" + ")}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" type="button" onClick={() => setEditorOpen(false)}>
              {t("lan.cancel")}
            </Button>
            <Button variant="primary" type="submit" disabled={macroBusy}>
              {t("tools.macros.saveAction")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Macro Deletion */}
      <ConfirmModal
        open={!!deleteTarget}
        title={t("tools.macros.deleteConfirmTitle")}
        description={deleteTarget ? t("tools.macros.deleteConfirmBody", { name: deleteTarget.label }) : ""}
        confirmLabel={t("tools.macros.deleteAction")}
        cancelLabel={t("lan.cancel")}
        variant="danger"
        pending={macroBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDeleteMacro(deleteTarget);
        }}
      />
    </div>
  );
}
