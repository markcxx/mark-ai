import { cn } from "@/lib/utils";

export function ToggleSwitch({
  "aria-label": ariaLabel,
  checked,
  className,
  disabled = false,
  onChange,
}: {
  "aria-label"?: string;
  checked: boolean;
  className?: string;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  const track = (
    <span
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
        checked ? "bg-primary" : "bg-black/15 dark:bg-white/20",
        disabled && "opacity-60",
        className,
      )}
    >
      <span
        className={cn(
          "inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform",
          checked ? "translate-x-[18px] bg-[var(--color-on-primary)]" : "translate-x-[3px] bg-white",
        )}
      />
    </span>
  );

  if (!onChange) return track;

  return (
    <button
      aria-label={ariaLabel}
      aria-checked={checked}
      className="inline-flex h-7 w-11 items-center justify-center rounded-lg transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed dark:hover:bg-white/[0.07]"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      role="switch"
      type="button"
    >
      {track}
    </button>
  );
}
