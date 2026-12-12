import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

gsap.registerPlugin(useGSAP);

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  lang?: string;
}

export interface SelectProps {
  label?: string;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  flipUp: boolean;
}

export function Select({
  label,
  value,
  options,
  placeholder,
  disabled = false,
  onChange,
  id,
  className = "",
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const labelId = `${selectId}-label`;
  const listboxId = `${selectId}-listbox`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [position, setPosition] = useState<MenuPosition>({ top: 0, left: 0, width: 200, flipUp: false });

  const selectedOption = options.find((opt) => opt.value === value);

  const firstEnabledIndex = useCallback(
    (start: number, step: 1 | -1) => {
      if (!options.length) return -1;
      for (let i = 0; i < options.length; i++) {
        const idx = (start + step * i + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options],
  );

  const openMenu = useCallback(() => {
    if (disabled || !options.length) return;
    const currentIdx = options.findIndex((opt) => opt.value === value && !opt.disabled);
    setHighlighted(currentIdx >= 0 ? currentIdx : firstEnabledIndex(0, 1));
    setOpen(true);
  }, [disabled, options, value, firstEnabledIndex]);

  const closeMenu = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const choose = useCallback(
    (option: SelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [onChange, closeMenu],
  );

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;

    const update = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const gap = 6;
      const estimatedHeight = Math.min(248, options.length * 36 + 10);
      const spaceBelow = window.innerHeight - rect.bottom - gap - 8;
      const spaceAbove = rect.top - gap - 8;
      const flipUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
      const actualHeight = menuRef.current?.offsetHeight ?? estimatedHeight;
      const top = flipUp ? Math.max(8, rect.top - actualHeight - gap) : rect.bottom + gap;
      setPosition({ top, left: rect.left, width: rect.width, flipUp });
    };

    update();
    const onResize = () => update();
    const onScroll = (event: Event) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      update();
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlighted((prev) => firstEnabledIndex(prev < 0 ? 0 : prev + 1, 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlighted((prev) => firstEnabledIndex(prev < 0 ? options.length - 1 : prev - 1, -1));
      } else if (event.key === "Enter" || event.key === " ") {
        if (highlighted >= 0 && options[highlighted]) {
          event.preventDefault();
          choose(options[highlighted]);
        }
      } else if (event.key === "Tab") {
        closeMenu(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, highlighted, options, choose, closeMenu, firstEnabledIndex]);

  useGSAP(
    () => {
      if (!open || !menuRef.current) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          menuRef.current,
          { opacity: 0, scale: 0.96, y: position.flipUp ? 4 : -4 },
          { opacity: 1, scale: 1, y: 0, duration: 0.16, ease: "power3.out", clearProps: "transform" },
        );
      });
      return () => mm.revert();
    },
    { scope: menuRef, dependencies: [open, position.flipUp] },
  );

  return (
    <div className={`grid gap-1.5 ${className}`.trim()}>
      {label && (
        <label id={labelId} htmlFor={selectId} className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-labelledby={label ? labelId : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        disabled={disabled}
        className="vault-select-trigger"
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openMenu();
          }
        }}
      >
        <span
          className={`min-w-0 flex-1 truncate ${selectedOption ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}
          lang={selectedOption?.lang}
        >
          {selectedOption?.label ?? placeholder ?? ""}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={1.75}
          aria-hidden="true"
          className={`shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--accent-primary)]" : ""
          }`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
            className="vault-select-menu fixed"
            style={{
              top: `${position.top}px`,
              left: `${position.left}px`,
              width: `${position.width}px`,
              transformOrigin: position.flipUp ? "bottom center" : "top center",
            }}
          >
            {options.map((option, index) => {
              const selected = option.value === value;
              const active = index === highlighted;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  disabled={option.disabled}
                  data-highlighted={active}
                  lang={option.lang}
                  className="vault-select-option"
                  onMouseEnter={() => {
                    if (!option.disabled) setHighlighted(index);
                  }}
                  onClick={() => choose(option)}
                >
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {selected && (
                    <Check
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="shrink-0 text-[var(--accent-primary)]"
                    />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
