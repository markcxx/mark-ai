"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Boxes,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  ScrollText,
  UsersRound,
} from "lucide-react";
import Image from "@/components/ui/AppImage";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Toaster } from "react-hot-toast";

import { AdminRefresh } from "@/components/admin/AdminPrimitives";
import { AnnouncementPanel } from "@/components/admin/AnnouncementPanel";
import { AuditPanel } from "@/components/admin/AuditPanel";
import { ModelsPanel } from "@/components/admin/ModelsPanel";
import { OverviewPanel } from "@/components/admin/OverviewPanel";
import { PlansPanel } from "@/components/admin/PlansPanel";
import { UsersPanel } from "@/components/admin/UsersPanel";
import { WaitlistPanel } from "@/components/admin/WaitlistPanel";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PRIMARY_COLOR_VALUES } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/stores/useSettingsStore";

export type AdminView =
  "audit" | "overview" | "users" | "waitlist" | "announcement" | "models" | "plans";

const views = [
  {
    description: "查看用户与系统运行情况",
    icon: LayoutDashboard,
    id: "overview" as const,
    label: "管理概览",
  },
  {
    description: "审核注册申请与邀请状态",
    icon: ClipboardList,
    id: "waitlist" as const,
    label: "等候名单",
  },
  {
    description: "管理账户、角色与使用状态",
    icon: UsersRound,
    id: "users" as const,
    label: "用户管理",
  },
  {
    description: "维护模型 API 价格，自动估算消息额度与积分",
    icon: Boxes,
    id: "models" as const,
    label: "模型管理",
  },
  {
    description: "管理付费套餐与开通方式",
    icon: CreditCard,
    id: "plans" as const,
    label: "套餐管理",
  },
  {
    description: "查看后台操作与安全记录",
    icon: ScrollText,
    id: "audit" as const,
    label: "审计日志",
  },
  {
    description: "编辑站点公告与注册页底部提示",
    icon: Megaphone,
    id: "announcement" as const,
    label: "站点公告",
  },
];

export function AdminConsole({ initialView = "overview" }: { initialView?: AdminView }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const general = useSettingsStore((state) => state.general);
  const settingsLoaded = useSettingsStore((state) => state.isLoaded);
  const [view, setView] = useState<AdminView>(initialView);
  const [overviewRangeDays, setOverviewRangeDays] = useState(14);
  const [overviewRefreshToken, setOverviewRefreshToken] = useState(0);
  const [overviewBusy, setOverviewBusy] = useState(false);
  useEffect(() => setView(initialView), [initialView]);
  const current = views.find((item) => item.id === view)!;

  useEffect(() => {
    if (!settingsLoaded) void useSettingsStore.getState().loadSettings();
  }, [settingsLoaded]);

  useEffect(() => {
    if (!settingsLoaded) return;
    const root = document.documentElement;
    root.dataset.primaryColor = general.primaryColor;
    if (general.primaryColor === "black") {
      root.style.removeProperty("--color-primary");
      root.style.removeProperty("--color-primary-container");
    } else {
      root.style.setProperty("--color-primary", PRIMARY_COLOR_VALUES[general.primaryColor]);
      root.style.setProperty(
        "--color-primary-container",
        PRIMARY_COLOR_VALUES[general.primaryColor],
      );
    }
    root.dataset.density = general.density;
    root.dataset.reduceMotion = general.reduceMotion ? "true" : "false";
    setTheme(general.themeMode);
  }, [general, setTheme, settingsLoaded]);

  return (
    <div className="flex h-dvh w-full min-w-0 overflow-hidden bg-[var(--chat-app-bg)] p-0 text-gray-900 dark:text-gray-100 md:gap-2 md:p-2">
      <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
      <aside className="hidden w-[244px] shrink-0 flex-col px-1.5 py-2 md:flex">
        <div className="mb-4 flex items-center gap-2.5 px-2 pt-0.5">
          <Image alt="MarkAI" className="h-7 w-7" height={28} src="/images/markai.svg" width={28} />
          <div className="min-w-0">
            <h1 className="font-jakarta text-sm font-semibold leading-tight text-gray-950 dark:text-white">
              MarkAI
            </h1>
            <p className="text-[11px] leading-4 text-gray-400">管理中心</p>
          </div>
        </div>
        <nav aria-label="管理导航" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {views.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors",
                  active
                    ? "bg-black/[0.05] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-white"
                    : "text-gray-600 hover:bg-black/[0.03] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-100",
                )}
                key={item.id}
                onClick={() => router.push(`/admin/${item.id}`)}
                type="button"
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 transition-colors",
                    active
                      ? "text-gray-700 dark:text-gray-200"
                      : "text-gray-400 dark:text-gray-500",
                  )}
                  size={16}
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="mt-2 border-t border-gray-200/70 pt-2 dark:border-white/[0.07]">
          <button
            className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-gray-500 transition-colors hover:bg-black/[0.03] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-100"
            onClick={() => router.push("/")}
            type="button"
          >
            <ArrowLeft className="shrink-0 text-gray-400 dark:text-gray-500" size={16} />
            <span className="truncate">返回对话</span>
          </button>
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--chat-panel-bg)] md:rounded-xl md:border md:border-gray-200/80 dark:md:border-white/[0.08]">
        <header className="sticky top-0 z-20 shrink-0 border-b border-gray-200/70 bg-[var(--chat-header-bg)] px-3 py-2.5 backdrop-blur-md md:px-6 md:py-3 dark:border-white/[0.07]">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-gray-400 md:hidden">MarkAI 管理中心</p>
              <h2 className="truncate text-[15px] font-semibold leading-6 text-gray-900 dark:text-gray-100">
                {current.label}
              </h2>
              <p className="mt-0.5 hidden truncate text-xs text-gray-500 dark:text-gray-400 md:block">
                {current.description}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {view === "overview" && (
                <div className="flex items-center gap-1.5" aria-label="概览时间范围">
                  <SegmentedControl
                    className="min-h-9 md:min-h-8 [&_button]:min-h-8 [&_button]:px-2.5 [&_button]:text-xs md:[&_button]:min-h-7"
                    onChange={setOverviewRangeDays}
                    options={[
                      { label: "7 天", value: 7 },
                      { label: "14 天", value: 14 },
                      { label: "30 天", value: 30 },
                    ]}
                    padding={2}
                    value={overviewRangeDays}
                  />
                  <AdminRefresh
                    loading={overviewBusy}
                    onClick={() => setOverviewRefreshToken((value) => value + 1)}
                  />
                </div>
              )}
              <button
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 md:hidden dark:text-gray-300 dark:hover:bg-white/[0.07]"
                onClick={() => router.push("/")}
                type="button"
              >
                <ArrowLeft size={14} />
                返回
              </button>
            </div>
          </div>
          <nav
            aria-label="移动端管理导航"
            className="mx-auto mt-2.5 grid max-w-[1360px] grid-cols-4 gap-1 md:hidden"
          >
            {views.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-medium transition-colors",
                    active
                      ? "bg-black/[0.06] text-gray-950 dark:bg-white/[0.1] dark:text-white"
                      : "text-gray-500 hover:bg-black/[0.03] dark:text-gray-400 dark:hover:bg-white/[0.05]",
                  )}
                  key={item.id}
                  onClick={() => router.push(`/admin/${item.id}`)}
                  type="button"
                >
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      active
                        ? "text-gray-700 dark:text-gray-200"
                        : "text-gray-400 dark:text-gray-500",
                    )}
                    size={15}
                  />
                  <span className="w-full truncate text-center">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1360px] px-3 py-4 pb-[max(24px,env(safe-area-inset-bottom))] md:px-6 md:py-5">
            {view === "overview" && (
              <OverviewPanel
                onBusyChange={setOverviewBusy}
                rangeDays={overviewRangeDays}
                refreshToken={overviewRefreshToken}
              />
            )}
            {view === "waitlist" && <WaitlistPanel />}
            {view === "users" && <UsersPanel />}
            {view === "audit" && <AuditPanel />}
            {view === "models" && <ModelsPanel />}
            {view === "plans" && <PlansPanel />}
            {view === "announcement" && <AnnouncementPanel />}
          </div>
        </div>
      </main>
    </div>
  );
}
