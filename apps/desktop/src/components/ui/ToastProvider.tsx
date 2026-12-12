import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

gsap.registerPlugin(useGSAP);

export type ToastTone = "success" | "warning" | "error" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  action?: ToastAction;
  durationMs: number;
}

interface ToastApi {
  show: (tone: ToastTone, message: string, options?: { action?: ToastAction; durationMs?: number }) => void;
  success: (message: string, action?: ToastAction) => void;
  warning: (message: string, action?: ToastAction) => void;
  error: (message: string, action?: ToastAction) => void;
  info: (message: string, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const toneIcon = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Info,
} as const;

const toneAccent: Record<ToastTone, string> = {
  success: "text-[var(--status-connected)] border-[var(--status-connected-border)] bg-[var(--status-connected-subtle)]",
  warning: "text-[var(--status-warning)] border-[var(--status-warning-border)] bg-[var(--status-warning-subtle)]",
  error: "text-[var(--status-error)] border-[var(--status-error-border)] bg-[var(--status-error-subtle)]",
  info: "text-[var(--accent-primary)] border-[var(--accent-border)] bg-[var(--accent-subtle)]",
};

function ToastRow({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const remaining = useRef(item.durationMs);
  const startedAt = useRef(Date.now());
  const timer = useRef<number | undefined>(undefined);
  const leaving = useRef(false);

  const dismiss = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const el = rowRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || reduced) {
      onDismiss(item.id);
      return;
    }
    gsap.to(el, {
      opacity: 0,
      y: 8,
      scale: 0.96,
      duration: 0.14,
      ease: "power2.in",
      onComplete: () => onDismiss(item.id),
    });
  }, [item.id, onDismiss]);

  useGSAP(
    () => {
      if (!rowRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          rowRef.current,
          { opacity: 0, y: 12, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: "power3.out", clearProps: "transform" },
        );
      });
      return () => mm.revert();
    },
    { scope: rowRef },
  );

  useEffect(() => {
    const startTimer = () => {
      startedAt.current = Date.now();
      timer.current = window.setTimeout(dismiss, Math.max(200, remaining.current));
    };
    startTimer();
    const onVisibility = () => {
      if (document.hidden) {
        if (timer.current) window.clearTimeout(timer.current);
        remaining.current = Math.max(200, remaining.current - (Date.now() - startedAt.current));
      } else if (!paused.current) {
        startTimer();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [dismiss]);

  const Icon = toneIcon[item.tone];

  return (
    <div
      ref={rowRef}
      role={item.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => {
        paused.current = true;
        if (timer.current) window.clearTimeout(timer.current);
        remaining.current = Math.max(300, remaining.current - (Date.now() - startedAt.current));
      }}
      onMouseLeave={() => {
        paused.current = false;
        startedAt.current = Date.now();
        timer.current = window.setTimeout(dismiss, remaining.current);
      }}
      className="pointer-events-auto flex w-full max-w-[23rem] items-start gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-elevated)]"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${toneAccent[item.tone]}`}
      >
        <Icon size={15} strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="m-0 text-[0.83125rem] font-medium leading-snug text-[var(--text-primary)]">
          {item.message}
        </p>
        {item.action && (
          <button
            type="button"
            className="vault-link mt-1 text-[0.78125rem]"
            onClick={() => {
              item.action?.onClick();
              dismiss();
            }}
          >
            {item.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label={t("ui.close")}
        onClick={dismiss}
        className="vault-btn vault-btn-ghost vault-btn-icon -mr-1 -mt-0.5 h-7 w-7 min-h-7 min-w-7 shrink-0"
      >
        <X size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    (tone: ToastTone, message: string, options?: { action?: ToastAction; durationMs?: number }) => {
      const id = ++seq.current;
      const durationMs = options?.durationMs ?? (tone === "error" ? 4800 : 3200);
      setItems((current) => [...current.slice(-3), { id, tone, message, action: options?.action, durationMs }]);
    },
    [],
  );

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, action) => show("success", message, { action }),
      warning: (message, action) => show("warning", message, { action }),
      error: (message, action) => show("error", message, { action }),
      info: (message, action) => show("info", message, { action }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-[90] flex w-[min(23rem,calc(100vw-2rem))] flex-col gap-2"
      >
        {items.map((item) => (
          <ToastRow key={item.id} item={item} onDismiss={remove} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      show: () => {},
      success: () => {},
      warning: () => {},
      error: () => {},
      info: () => {},
    } satisfies ToastApi;
  }
  return ctx;
}
