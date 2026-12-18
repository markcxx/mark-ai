"use client";
import type { CSSProperties, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

export function SettingsSplitView({
  sidebar,
  children,
  showDetail = false,
  sidebarWidth = 272,
  contentRef,
}: {
  sidebar: ReactNode;
  children: ReactNode;
  showDetail?: boolean;
  sidebarWidth?: number;
  contentRef?: Ref<HTMLElement>;
}) {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col text-gray-900 dark:text-gray-100 md:flex-row">
      <aside
        className={cn(
          "max-h-64 w-full shrink-0 overflow-y-auto border-b border-gray-200/70 bg-[var(--chat-panel-bg)] dark:border-white/[0.07] md:max-h-none md:w-[var(--settings-detail-sidebar)] md:border-b-0 md:border-r",
          showDetail && "hidden md:block",
        )}
        style={{ "--settings-detail-sidebar": `${sidebarWidth}px` } as CSSProperties}
      >
        {sidebar}
      </aside>
      <section ref={contentRef} className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div className="mx-auto w-full max-w-[960px]">{children}</div>
      </section>
    </div>
  );
}
