import { useId } from "react";

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
  description?: string;
  id?: string;
}) {
  const autoId = useId();
  const controlId = id ?? autoId;
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <label htmlFor={controlId} className={`min-w-0 flex-1 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
        <span className="block text-[0.875rem] font-medium text-[var(--text-primary)]">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[0.78125rem] leading-snug text-[var(--text-secondary)]">
            {description}
          </span>
        )}
      </label>
      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className="vault-switch-track mt-0.5"
        onClick={() => onChange(!checked)}
      >
        <span className="vault-switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}
