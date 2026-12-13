import { useCallback, useRef, useState } from "react";

export interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (value: number) => void;
  onDragStart?: () => void;
  onCommit?: (value: number) => void;
  className?: string;
}

export function Slider({
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  ariaLabel,
  onChange,
  onDragStart,
  onCommit,
  className = "",
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const latestValue = useRef(value);
  latestValue.current = value;

  const span = Math.max(1, max - min);
  const clamped = Math.min(max, Math.max(min, value));
  const fraction = (clamped - min) / span;

  const valueFromClientX = useCallback(
    (clientX: number) => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return latestValue.current;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const raw = min + ratio * span;
      const snapped = Math.round(raw / step) * step;
      return Math.min(max, Math.max(min, snapped));
    },
    [max, min, span, step],
  );

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    onDragStart?.();
    const next = valueFromClientX(event.clientX);
    latestValue.current = next;
    onChange(next);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || disabled) return;
    const next = valueFromClientX(event.clientX);
    if (next !== latestValue.current) {
      latestValue.current = next;
      onChange(next);
    }
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    onCommit?.(latestValue.current);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") next = Math.min(max, clamped + step * 5);
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = Math.max(min, clamped - step * 5);
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    if (next !== null) {
      event.preventDefault();
      latestValue.current = next;
      onChange(next);
      onCommit?.(next);
    }
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(clamped)}
      aria-disabled={disabled}
      data-dragging={dragging}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
      className={`vault-slider ${disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"} ${className}`}
    >
      <div className="vault-slider-track" aria-hidden="true">
        <div className="vault-slider-fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
      <div
        className="vault-slider-thumb"
        aria-hidden="true"
        style={{ left: `${fraction * 100}%` }}
      />
    </div>
  );
}
