"use client";

import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Toaster } from "react-hot-toast";
import Image from "@/components/ui/AppImage";
import { AppInput } from "@/components/ui/AppInput";
import { IconButton } from "@/components/ui/IconButton";
import { useAppliedSettings } from "@/hooks/useAppliedSettings";
import { setGuestMode } from "@/lib/client/guest-mode";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/stores/useSessionStore";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useUIStore } from "@/stores/useUIStore";
import { FileManagerDrawer } from "./FileManagerDrawer";
import {
  SETTINGS_GROUPS,
  SETTINGS_SEARCH,
  SETTINGS_SECTIONS,
  type SettingsSection,
} from "./settings/settings-sections";
import { SettingsSkeleton } from "./settings/SettingsPrimitives";

const ProfileSettings = dynamic(
  () => import("./settings/ProfileSettings").then((m) => m.ProfileSettings),
  { loading: SettingsSkeleton },
);
const PersonalizationSettings = dynamic(
  () => import("./settings/ProfileSettings").then((m) => m.PersonalizationSettings),
  { loading: SettingsSkeleton },
);
const AppearanceSettings = dynamic(
  () => import("./settings/GeneralSettingsSections").then((m) => m.AppearanceSettings),
  { loading: SettingsSkeleton },
);
const ChatSettings = dynamic(
  () => import("./settings/GeneralSettingsSections").then((m) => m.ChatSettings),
  { loading: SettingsSkeleton },
);
const SpeechSettings = dynamic(
  () => import("./settings/GeneralSettingsSections").then((m) => m.SpeechSettings),
  { loading: SettingsSkeleton },
);
const HotkeySettings = dynamic(
  () => import("./settings/GeneralSettingsSections").then((m) => m.HotkeySettings),
  { loading: SettingsSkeleton },
);
const ServiceModelSettings = dynamic(
  () => import("./settings/GeneralSettingsSections").then((m) => m.ServiceModelSettings),
  { loading: SettingsSkeleton },
);
const ProviderSettings = dynamic(
  () => import("./settings/ProviderSettings").then((m) => m.ProviderSettings),
  { loading: SettingsSkeleton },
);
const UsageSettings = dynamic(
  () => import("./settings/UsageSettings").then((m) => m.UsageSettings),
  { loading: SettingsSkeleton },
);
const SubscriptionSettings = dynamic(
  () => import("./settings/SubscriptionSettings").then((m) => m.SubscriptionSettings),
  { loading: SettingsSkeleton },
);
const StorageSettings = dynamic(
  () => import("./settings/StorageSettings").then((m) => m.StorageSettings),
  { loading: SettingsSkeleton },
);
const SecuritySettings = dynamic(
  () => import("./settings/SecuritySettings").then((m) => m.SecuritySettings),
  { loading: SettingsSkeleton },
);
const SkillsSettings = dynamic(
  () => import("./settings/SkillsSettings").then((m) => m.SkillsSettings),
  { loading: SettingsSkeleton },
);
const AdvancedSettings = dynamic(
  () => import("./settings/SystemSettings").then((m) => m.AdvancedSettings),
  { loading: SettingsSkeleton },
);
const AboutSettings = dynamic(
  () => import("./settings/SystemSettings").then((m) => m.AboutSettings),
  { loading: SettingsSkeleton },
);
const UnavailableSettings = dynamic(
  () => import("./settings/SystemSettings").then((m) => m.UnavailableSettings),
  { loading: SettingsSkeleton },
);

const SYNC_SECTIONS = new Set<SettingsSection>([
  "appearance",
  "hotkey",
  "chat",
  "service-model",
  "personalization",
  "speech",
  "advanced",
]);

function groupLabelForSection(section: SettingsSection) {
  return (
    SETTINGS_GROUPS.find((group) => group.items.some((item) => item.id === section))?.label ||
    SETTINGS_GROUPS[0].label
  );
}

export function SettingsWorkspace({ section }: { section: SettingsSection }) {
  setGuestMode(false);
  useAppliedSettings();
  const router = useRouter();
  const fileManagerOpen = useUIStore((s) => s.fileManagerOpen);
  const settingsLoaded = useSettingsStore((s) => s.isLoaded);
  const saveState = useSettingsStore((s) => s.saveState);

  useEffect(() => {
    if (!useSettingsStore.getState().isLoaded) void useSettingsStore.getState().loadSettings();
    void useUIStore.getState().loadModels();
  }, []);

  const [query, setQuery] = useState("");
  const [mobileAccordionOpen, setMobileAccordionOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openMobileGroups, setOpenMobileGroups] = useState<string[]>(() => [
    groupLabelForSection(section),
  ]);
  const content = useRef<HTMLDivElement>(null);

  const current = SETTINGS_SECTIONS.find((item) => item.id === section)!;
  const currentGroupLabel = groupLabelForSection(section);
  const matches = SETTINGS_SEARCH(query);
  const isSplitSection = section === "providers" || section === "skills";
  const syncSettings = SYNC_SECTIONS.has(section);

  useEffect(() => {
    setOpenMobileGroups((prev) =>
      prev.includes(currentGroupLabel) ? prev : [...prev, currentGroupLabel],
    );
  }, [currentGroupLabel]);

  const close = () => {
    const sessionId = useSessionStore.getState().activeSessionId;
    router.push(sessionId ? `/${sessionId}` : "/");
  };

  const select = (id: SettingsSection) => {
    router.push(`/settings/${id}`, { scroll: false });
    setMobileAccordionOpen(false);
    setQuery("");
    content.current?.scrollTo({ top: 0 });
  };

  const toggleMobileGroup = (label: string) => {
    setOpenMobileGroups((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  const openFiles = () => useUIStore.getState().setFileManagerOpen(true);

  const renderPage = () => {
    switch (section) {
      case "profile":
        return <ProfileSettings onSecurity={() => select("security")} />;
      case "appearance":
        return <AppearanceSettings />;
      case "hotkey":
        return <HotkeySettings />;
      case "security":
        return <SecuritySettings />;
      case "statistics":
        return <UsageSettings />;
      case "usage":
        return <UsageSettings detail />;
      case "plans":
      case "billing":
      case "credits":
      case "referral":
        return <SubscriptionSettings section={section} />;
      case "providers":
        return <ProviderSettings />;
      case "service-model":
        return <ServiceModelSettings />;
      case "chat":
        return <ChatSettings />;
      case "personalization":
        return <PersonalizationSettings />;
      case "speech":
        return <SpeechSettings />;
      case "skills":
        return <SkillsSettings />;
      case "storage":
        return <StorageSettings onOpenFiles={openFiles} />;
      case "advanced":
        return <AdvancedSettings />;
      case "about":
        return <AboutSettings />;
      case "trash":
      case "apikey":
      case "oauth-apps":
      case "labs":
        return <UnavailableSettings section={section} />;
    }
  };

  const saveStatusText =
    saveState === "error"
      ? "同步失败 · 本地已生效"
      : saveState === "saving"
        ? "正在保存…"
        : "自动保存";

  return (
    <>
      <Toaster position="top-center" />
      <div className="markai-settings-workspace flex h-dvh w-full min-w-0 overflow-hidden bg-[var(--chat-app-bg)] p-0 text-gray-900 dark:text-gray-100 md:gap-2 md:p-2">
        <aside
          className={cn(
            "hidden w-[244px] shrink-0 flex-col px-1.5 py-2",
            sidebarCollapsed ? "md:hidden" : "md:flex",
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-2 px-2 pt-0.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <Image alt="MarkAI" className="h-7 w-7" height={28} src="/images/markai.svg" width={28} />
              <div className="min-w-0">
                <h1 className="font-jakarta text-sm font-semibold leading-tight text-gray-950 dark:text-white">
                  MarkAI
                </h1>
                <p className="text-[11px] leading-4 text-gray-400">偏好设置</p>
              </div>
            </div>
            <IconButton
              aria-label="收起设置导航"
              data-markai-tooltip="收起设置导航"
              onClick={() => setSidebarCollapsed(true)}
              shape="rounded"
              size="xs"
            >
              <PanelLeftClose size={15} />
            </IconButton>
          </div>

          <div className="relative mb-2 px-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              size={14}
            />
            <AppInput
              aria-label="搜索设置"
              className="h-8 pl-8 pr-7 text-xs"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索设置…"
              value={query}
            />
            {query && (
              <button
                aria-label="清空搜索"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                data-markai-tooltip="清空搜索"
                onClick={() => setQuery("")}
                type="button"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <nav
            aria-label="设置分类"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-1 py-2"
          >
            {SETTINGS_GROUPS.map((group) => {
              const items = group.items.filter((item) =>
                matches.some((match) => match.id === item.id),
              );
              if (!items.length) return null;
              return (
                <div key={group.label}>
                  <p className="mb-1 px-2 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {items.map((item) => {
                      const active = section === item.id;
                      return (
                        <button
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors",
                            active
                              ? "bg-black/[0.05] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-white"
                              : "text-gray-600 hover:bg-black/[0.03] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-100",
                          )}
                          key={item.id}
                          onClick={() => select(item.id)}
                          type="button"
                        >
                          <item.icon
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
                  </div>
                </div>
              );
            })}
            {!matches.length && (
              <p className="px-2 py-4 text-xs text-gray-400">没有找到相关设置</p>
            )}
          </nav>

          <div className="mt-2 space-y-1 border-t border-gray-200/70 pt-2 dark:border-white/[0.07]">
            <button
              className={cn(
                "flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-xs transition-colors",
                section === "plans"
                  ? "bg-black/[0.05] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-white"
                  : "text-gray-500 hover:bg-black/[0.03] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-100",
              )}
              onClick={() => select("plans")}
              type="button"
            >
              <Sparkles className="shrink-0 text-gray-400 dark:text-gray-500" size={15} />
              <span className="min-w-0 flex-1 truncate">订阅与套餐</span>
            </button>
            <button
              className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2 text-sm text-gray-500 transition-colors hover:bg-black/[0.03] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-100"
              onClick={close}
              type="button"
            >
              <ArrowLeft className="shrink-0 text-gray-400 dark:text-gray-500" size={16} />
              <span className="truncate">返回对话</span>
            </button>
          </div>
        </aside>

        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--chat-panel-bg)] md:rounded-xl md:border md:border-gray-200/80 dark:md:border-white/[0.08]">
          <header className="sticky top-0 z-20 shrink-0 border-b border-gray-200/70 bg-[var(--chat-header-bg)] px-3 py-2.5 backdrop-blur-md md:px-6 md:py-3 dark:border-white/[0.07]">
            <div className="mx-auto flex max-w-[960px] items-center gap-2">
              {sidebarCollapsed && (
                <IconButton
                  aria-label="展开设置导航"
                  className="hidden md:inline-flex"
                  data-markai-tooltip="展开设置导航"
                  onClick={() => setSidebarCollapsed(false)}
                  shape="rounded"
                  size="sm"
                >
                  <PanelLeftOpen size={16} />
                </IconButton>
              )}

              <button
                aria-expanded={mobileAccordionOpen}
                className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-black/[0.03] md:hidden dark:hover:bg-white/[0.05]"
                onClick={() => setMobileAccordionOpen((open) => !open)}
                type="button"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] text-gray-400">
                    设置 · {currentGroupLabel}
                  </p>
                  <h2 className="truncate text-sm font-semibold leading-5 text-gray-900 dark:text-gray-100">
                    {current.label}
                  </h2>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 text-gray-400 transition-transform duration-150",
                    mobileAccordionOpen && "rotate-180",
                  )}
                  size={16}
                />
              </button>

              <div className="hidden min-w-0 flex-1 md:block">
                <h2 className="truncate text-[15px] font-semibold leading-6 text-gray-900 dark:text-gray-100">
                  {current.label}
                </h2>
                <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">
                  {current.description}
                </p>
              </div>

              {syncSettings && (
                <span
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px]",
                    saveState === "error"
                      ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400"
                      : "text-gray-400 dark:text-gray-500",
                  )}
                  role="status"
                >
                  {saveStatusText}
                </span>
              )}

              <IconButton
                aria-label="关闭设置"
                data-markai-tooltip="返回对话"
                onClick={close}
                shape="rounded"
                size="sm"
              >
                <X size={18} />
              </IconButton>
            </div>
          </header>

          {mobileAccordionOpen && (
            <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--chat-app-bg)] p-3 pb-[max(24px,env(safe-area-inset-bottom))] md:hidden">
              <div className="relative mb-3">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  size={14}
                />
                <AppInput
                  aria-label="搜索设置"
                  className="h-10 pl-9 pr-8 text-sm"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索设置…"
                  value={query}
                />
                {query && (
                  <button
                    aria-label="清空搜索"
                    className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                    onClick={() => setQuery("")}
                    type="button"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <nav
                aria-label="移动端设置分类手风琴"
                className="overflow-hidden rounded-xl border border-gray-200/80 bg-[var(--chat-panel-bg)] divide-y divide-gray-100 dark:border-white/[0.08] dark:divide-white/[0.06]"
              >
                {SETTINGS_GROUPS.map((group) => {
                  const items = group.items.filter((item) =>
                    matches.some((match) => match.id === item.id),
                  );
                  if (!items.length) return null;
                  const expanded = Boolean(query) || openMobileGroups.includes(group.label);
                  const containsActive = items.some((item) => item.id === section);
                  return (
                    <div key={group.label}>
                      <button
                        aria-expanded={expanded}
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-medium text-gray-800 dark:text-gray-200"
                        onClick={() => toggleMobileGroup(group.label)}
                        type="button"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate">{group.label}</span>
                          {containsActive && !expanded && (
                            <span className="truncate text-xs font-normal text-gray-400">
                              · {current.label}
                            </span>
                          )}
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 text-gray-400 transition-transform duration-150",
                            !expanded && "-rotate-90",
                          )}
                          size={15}
                        />
                      </button>
                      {expanded && (
                        <div className="space-y-0.5 border-t border-gray-100 px-2 py-1.5 dark:border-white/[0.06]">
                          {items.map((item) => {
                            const active = section === item.id;
                            return (
                              <button
                                aria-current={active ? "page" : undefined}
                                className={cn(
                                  "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors",
                                  active
                                    ? "bg-black/[0.05] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-white"
                                    : "text-gray-600 hover:bg-black/[0.03] dark:text-gray-400 dark:hover:bg-white/[0.05]",
                                )}
                                key={item.id}
                                onClick={() => select(item.id)}
                                type="button"
                              >
                                <item.icon
                                  aria-hidden="true"
                                  className={cn(
                                    "shrink-0",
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
                        </div>
                      )}
                    </div>
                  );
                })}
                {!matches.length && (
                  <p className="px-4 py-8 text-center text-xs text-gray-400">没有找到相关设置</p>
                )}
              </nav>
            </div>
          )}

          <div
            className={cn(
              "min-h-0 flex-1",
              mobileAccordionOpen && "hidden md:block",
              isSplitSection ? "overflow-hidden" : "overflow-y-auto",
            )}
            ref={content}
          >
            {!settingsLoaded ? (
              <div className="mx-auto w-full max-w-[960px] px-4 py-5 md:px-6">
                <SettingsSkeleton />
              </div>
            ) : isSplitSection ? (
              renderPage()
            ) : (
              <div className="mx-auto w-full max-w-[960px] px-4 pb-[max(96px,env(safe-area-inset-bottom))] pt-5 md:px-6">
                <div key={section}>{renderPage()}</div>
              </div>
            )}
          </div>
        </main>
      </div>
      {fileManagerOpen && (
        <FileManagerDrawer open onClose={() => useUIStore.getState().setFileManagerOpen(false)} />
      )}
    </>
  );
}
