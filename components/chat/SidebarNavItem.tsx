"use client";

import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function SidebarNavItem({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active?: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={cn(
        "group flex min-h-10 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:min-h-8.5",
        active
          ? "bg-black/[0.06] font-medium text-gray-900 dark:bg-white/[0.09] dark:text-gray-100"
          : "text-gray-600 hover:bg-black/[0.045] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-gray-100",
      )}
      onClick={onClick}
      type="button"
    >
      <Icon
        className={cn(
          "shrink-0 transition-colors",
          active
            ? "text-gray-700 dark:text-gray-200"
            : "text-gray-400 group-hover:text-gray-600 dark:text-gray-500 dark:group-hover:text-gray-300",
        )}
        size={15}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}
