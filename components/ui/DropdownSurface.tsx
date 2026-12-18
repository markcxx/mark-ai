"use client";

import type { HTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

export function DropdownSurface({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "z-50 origin-top-right animate-[menu-in_150ms_cubic-bezier(0.22,1,0.36,1)] rounded-xl border border-black/[0.08] bg-[var(--chat-popover-bg)] p-1.5 shadow-[0_10px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.05)] dark:border-white/[0.1] dark:shadow-[0_16px_44px_rgba(0,0,0,0.52)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
