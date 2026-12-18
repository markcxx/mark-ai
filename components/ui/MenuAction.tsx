"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function MenuAction({
  danger,
  icon: Icon,
  label,
  onClick,
}: {
  danger?: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:min-h-8 md:text-[13px]",
        danger
          ? "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
          : "text-gray-700 hover:bg-black/[0.045] hover:text-gray-950 dark:text-gray-200 dark:hover:bg-white/[0.07] dark:hover:text-white",
      )}
      onClick={onClick}
      type="button"
    >
      <Icon
        className={cn(
          "shrink-0",
          danger ? "text-red-500 dark:text-red-400" : "text-gray-400 dark:text-gray-500",
        )}
        size={15}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

export function MenuSwitchAction({
  checked,
  icon: Icon,
  label,
  onClick,
}: {
  checked: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-checked={checked}
      className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] text-gray-700 transition-colors hover:bg-black/[0.045] hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:text-gray-200 dark:hover:bg-white/[0.07] dark:hover:text-white md:min-h-8 md:text-[13px]"
      onClick={onClick}
      role="menuitemcheckbox"
      type="button"
    >
      <Icon className="shrink-0 text-gray-400 dark:text-gray-500" size={15} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span
        className={cn(
          "relative h-4.5 w-8 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-black/15 dark:bg-white/20",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full shadow-sm transition-transform",
            checked ? "translate-x-4 bg-[var(--color-on-primary)]" : "translate-x-0.5 bg-white",
          )}
        />
      </span>
    </button>
  );
}
