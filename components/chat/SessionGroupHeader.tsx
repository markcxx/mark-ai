"use client";

import { ChevronDown, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export function SessionGroupHeader({
  collapsed,
  count,
  label,
  onToggle,
}: {
  collapsed: boolean;
  count: number;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      aria-expanded={!collapsed}
      aria-label={`${label}，${count} 个会话，${collapsed ? "展开" : "收起"}`}
      className="group flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-left text-[11px] font-medium text-gray-400/90 transition-colors hover:text-gray-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:text-gray-500 dark:hover:text-gray-300 md:h-7"
      onClick={onToggle}
      type="button"
    >
      <span className="truncate">{label}</span>
      {collapsed && (
        <span className="font-jakarta text-[10.5px] tabular-nums text-gray-400/75 dark:text-gray-500/80">
          {count}
        </span>
      )}
      <span
        className={cn(
          "ml-auto shrink-0 transition-opacity",
          collapsed
            ? "opacity-100"
            : "opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100",
        )}
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
      </span>
    </button>
  );
}
