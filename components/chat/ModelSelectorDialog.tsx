"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Info,
  Pin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";

import type { ConfiguredModel } from "@/lib/chat/types";
import { getModelDisplayName, getModelKey } from "@/lib/chat/helpers";
import {
  formatContextWindow,
  hasKnownContextWindow,
  type ModelMetadata,
  type ModelPricing,
} from "@/lib/model-metadata";
import { getConfiguredModelMetadata } from "@/lib/model-catalog";
import { isImageGenerationModel } from "@/lib/chat/image-models";
import { compareModelProviders, sortModelsByFamily } from "@/lib/model-sorting";
import { isNewModel } from "@/lib/model-presentation";
import { useModelPresentationTime } from "@/hooks/useModelPresentationTime";
import { cn } from "@/lib/utils";

import { ModelDetailCard } from "./ModelDetailCard";
import { formatCredits, isProOnly, perMessageCredits, useCreditStore } from "@/stores/useCreditStore";
import {
  getModelVendor,
  ModelBrandIcon,
  ProviderBrandIcon,
  VendorIcon,
  type ModelVendor,
} from "./ModelBrandIcon";

export type ModelSelectionOption = { key: string; label: string; description?: string };
const EMPTY_SELECTION_OPTIONS: ModelSelectionOption[] = [];

type ModelTypeFilter = "all" | "image" | "text";
type ModelGroup = { key: string; label: string; models: ConfiguredModel[] };
type ModelSection = { groups: ModelGroup[]; key: "image" | "text"; label: string };
type Placement = {
  detailLeft: number | null;
  height: number;
  left: number;
  top: number;
};

const LIST_WIDTH = 420;
const DETAIL_WIDTH = 316;
const GAP = 8;
const MARGIN = 12;
const PINNED_MODELS_STORAGE_KEY = "markai:pinned-models";
const RECENT_MODELS_STORAGE_KEY = "markai:recent-models";
const MAX_RECENT_MODELS = 4;

const TYPE_TABS: { label: string; value: ModelTypeFilter }[] = [
  { label: "全部", value: "all" },
  { label: "文本", value: "text" },
  { label: "图片", value: "image" },
];

const OTHER_VENDOR: ModelVendor = { key: "other", label: "其他", slug: "" };
const vendorOf = (model: ConfiguredModel) =>
  getModelVendor(model.id, model.provider) || OTHER_VENDOR;

const readStringList = (key: string): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
};

const writeStringList = (key: string, values: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* Ignore storage quota or private mode failures. */
  }
};

const matchesKeyword = (
  model: ConfiguredModel,
  keyword: string,
  providerLabel: string,
) =>
  !keyword ||
  model.id.toLowerCase().includes(keyword) ||
  getModelDisplayName(model.id).toLowerCase().includes(keyword) ||
  providerLabel.toLowerCase().includes(keyword) ||
  Boolean(model.presentation?.displayName.toLowerCase().includes(keyword)) ||
  Boolean(model.presentation?.description.toLowerCase().includes(keyword)) ||
  Boolean(model.metadata?.displayName.toLowerCase().includes(keyword)) ||
  Boolean(model.metadata?.description.toLowerCase().includes(keyword));

const getModelBrief = (
  model: ConfiguredModel,
  metadata?: ModelMetadata,
  imageModel = false,
): string => {
  const explicit = (model.presentation?.description || metadata?.description || "").trim();
  if (explicit) return explicit;
  const tags: string[] = [];
  if (imageModel) tags.push("图片生成与多轮编辑");
  if (!imageModel && metadata?.supportsVision) tags.push("视觉理解");
  if (metadata?.supportsVideo) tags.push("视频理解");
  if (metadata?.supportsToolCalling) tags.push("工具调用");
  if (model.thinking || metadata?.supportsReasoning) tags.push("深度思考");
  return tags.length > 0 ? tags.join(" · ") : model.id;
};

const formatCompactPrice = (pricing?: ModelPricing): string | null => {
  if (!pricing) return null;
  const symbol = pricing.currency === "CNY" ? "¥" : "$";
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2))));
  return `${symbol}${fmt(pricing.input)}/${symbol}${fmt(pricing.output)}`;
};

export function ModelSelectorDialog({
  anchorRef,
  availableModels,
  modelSearchKeyword,
  onClose,
  open,
  providerNames,
  selectedModelKey,
  setModelSearchKeyword,
  setSelectedModelKey,
  selectionOptions = EMPTY_SELECTION_OPTIONS,
}: {
  /** Trigger the popover attaches to; without one it is centered in the viewport. */
  anchorRef?: RefObject<HTMLElement | null>;
  selectionOptions?: ModelSelectionOption[];
  availableModels: ConfiguredModel[];
  modelSearchKeyword: string;
  onClose: () => void;
  open: boolean;
  providerNames: Record<string, string>;
  selectedModelKey: string;
  setModelSearchKeyword: (keyword: string) => void;
  setSelectedModelKey: (key: string) => void;
}) {
  const now = useModelPresentationTime(availableModels);
  const credits = useCreditStore((state) => state.summary);
  const panelRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [typeFilter, setTypeFilter] = useState<ModelTypeFilter>("all");
  const [vendorFilter, setVendorFilter] = useState("all");
  const [vendorMenuOpen, setVendorMenuOpen] = useState(false);
  const [activeKey, setActiveKey] = useState(selectedModelKey);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [sheet, setSheet] = useState(false);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [pinnedKeys, setPinnedKeys] = useState<string[]>([]);
  const [recentKeys, setRecentKeys] = useState<string[]>([]);

  const detailModel = availableModels.find((model) => getModelKey(model) === detailKey);
  const keyword = modelSearchKeyword.trim().toLowerCase();
  const hasImageModels = availableModels.some((model) => isImageGenerationModel(model.id));

  useEffect(() => {
    const sync = () => {
      setPinnedKeys(readStringList(PINNED_MODELS_STORAGE_KEY));
      setRecentKeys(readStringList(RECENT_MODELS_STORAGE_KEY));
    };
    sync();
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === PINNED_MODELS_STORAGE_KEY ||
        event.key === RECENT_MODELS_STORAGE_KEY
      ) {
        sync();
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const modelByKey = useMemo(() => {
    const map = new Map<string, ConfiguredModel>();
    for (const model of availableModels) {
      map.set(getModelKey(model), model);
    }
    return map;
  }, [availableModels]);

  const pinnedModels = useMemo(
    () =>
      pinnedKeys
        .map((key) => modelByKey.get(key))
        .filter((model): model is ConfiguredModel => {
          if (!model) return false;
          if (typeFilter === "text" && isImageGenerationModel(model.id)) return false;
          if (typeFilter === "image" && !isImageGenerationModel(model.id)) return false;
          if (vendorFilter !== "all" && vendorOf(model).key !== vendorFilter) return false;
          return matchesKeyword(model, keyword, providerNames[model.provider] || model.provider);
        }),
    [keyword, modelByKey, pinnedKeys, providerNames, typeFilter, vendorFilter],
  );

  const recentModels = useMemo(() => {
    if (pinnedModels.length > 0 || keyword || vendorFilter !== "all" || typeFilter !== "all") {
      return [];
    }
    return recentKeys
      .map((key) => modelByKey.get(key))
      .filter((model): model is ConfiguredModel => Boolean(model));
  }, [keyword, modelByKey, pinnedModels.length, recentKeys, typeFilter, vendorFilter]);

  const vendors = useMemo(() => {
    const counts = new Map<string, ModelVendor & { count: number }>();
    for (const model of availableModels) {
      const vendor = vendorOf(model);
      counts.set(vendor.key, { ...vendor, count: (counts.get(vendor.key)?.count || 0) + 1 });
    }
    return [...counts.values()].sort(
      (left, right) =>
        Number(left.key === "other") - Number(right.key === "other") ||
        right.count - left.count ||
        left.label.localeCompare(right.label),
    );
  }, [availableModels]);
  const activeVendor = vendors.find((vendor) => vendor.key === vendorFilter);

  const sections = useMemo(() => {
    const matches = availableModels.filter(
      (model) =>
        (vendorFilter === "all" || vendorOf(model).key === vendorFilter) &&
        matchesKeyword(model, keyword, providerNames[model.provider] || model.provider),
    );
    const buildGroups = (models: ConfiguredModel[]) => {
      const byProvider = new Map<string, ConfiguredModel[]>();
      for (const model of models) {
        byProvider.set(model.provider, [...(byProvider.get(model.provider) || []), model]);
      }
      return [...byProvider.keys()].sort(compareModelProviders).map((provider): ModelGroup => ({
        key: provider,
        label: providerNames[provider] || provider,
        models: sortModelsByFamily(byProvider.get(provider)!),
      }));
    };
    const result: ModelSection[] = [];
    if (typeFilter !== "image") {
      result.push({
        groups: buildGroups(matches.filter((model) => !isImageGenerationModel(model.id))),
        key: "text",
        label: "文本模型",
      });
    }
    if (typeFilter !== "text") {
      result.push({
        groups: buildGroups(matches.filter((model) => isImageGenerationModel(model.id))),
        key: "image",
        label: "图片生成",
      });
    }
    return result.filter((section) => section.groups.length > 0);
  }, [availableModels, keyword, providerNames, typeFilter, vendorFilter]);

  const orderedModels = useMemo(
    () => sections.flatMap((section) => section.groups.flatMap((group) => group.models)),
    [sections],
  );
  const matchingOptions = useMemo(
    () =>
      selectionOptions.filter(
        (option) =>
          !keyword || `${option.label} ${option.description || ""}`.toLowerCase().includes(keyword),
      ),
    [keyword, selectionOptions],
  );
  const orderedKeys = useMemo(
    () => [...matchingOptions.map((option) => option.key), ...orderedModels.map(getModelKey)],
    [matchingOptions, orderedModels],
  );
  const activeModel = selectionOptions.some((option) => option.key === activeKey)
    ? undefined
    : orderedModels.find((model) => getModelKey(model) === activeKey) ||
      availableModels.find((model) => getModelKey(model) === selectedModelKey);

  useEffect(() => {
    if (open) {
      setActiveKey(selectedModelKey);
      setPinnedKeys(readStringList(PINNED_MODELS_STORAGE_KEY));
      setRecentKeys(readStringList(RECENT_MODELS_STORAGE_KEY));
      void useCreditStore.getState().load();
      return;
    }
    setTypeFilter("all");
    setVendorFilter("all");
    setVendorMenuOpen(false);
    setPlacement(null);
    setDetailKey(null);
  }, [open, selectedModelKey]);

  useEffect(() => {
    if (orderedKeys.length === 0 || orderedKeys.includes(activeKey)) return;
    setActiveKey(orderedKeys[0]);
  }, [activeKey, orderedKeys]);

  // Anchor to the trigger: open toward the larger free side, right edges aligned,
  // with the detail card on whichever side of the list has room.
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const mobile = viewportWidth < 640;
      setSheet(mobile);
      if (mobile) {
        setPlacement({
          detailLeft: null,
          height: Math.round(viewportHeight * 0.8),
          left: 0,
          top: 0,
        });
        return;
      }
      const listWidth = Math.min(LIST_WIDTH, viewportWidth - MARGIN * 2);
      const anchor = anchorRef?.current?.getBoundingClientRect();
      const maxHeight = Math.min(580, viewportHeight - MARGIN * 2);
      let left: number;
      let top: number;
      let height: number;
      if (anchor) {
        const spaceAbove = anchor.top - GAP - MARGIN;
        const spaceBelow = viewportHeight - anchor.bottom - GAP - MARGIN;
        const above = spaceAbove >= Math.min(maxHeight, 420) || spaceAbove > spaceBelow;
        height = Math.min(maxHeight, above ? spaceAbove : spaceBelow);
        top = above ? anchor.top - GAP - height : anchor.bottom + GAP;
        left = anchor.right - listWidth;
      } else {
        height = maxHeight;
        top = (viewportHeight - height) / 2;
        left = (viewportWidth - listWidth) / 2;
      }
      left = Math.max(MARGIN, Math.min(left, viewportWidth - listWidth - MARGIN));
      const roomRight = viewportWidth - (left + listWidth) - GAP - MARGIN;
      const roomLeft = left - GAP - MARGIN;
      const detailLeft =
        roomRight >= DETAIL_WIDTH
          ? left + listWidth + GAP
          : roomLeft >= DETAIL_WIDTH
            ? left - GAP - DETAIL_WIDTH
            : null;
      setPlacement({ detailLeft, height, left, top });
    };
    update();
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open || !placement) return;
    requestAnimationFrame(() => {
      listRef.current
        ?.querySelector<HTMLElement>('[data-model-selected="true"]')
        ?.scrollIntoView({ block: "center" });
      if (!sheet) searchInputRef.current?.focus();
    });
    // Only on open; filtering should not re-scroll to the selected row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, Boolean(placement)]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || detailRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (detailKey) setDetailKey(null);
      else if (vendorMenuOpen) setVendorMenuOpen(false);
      else onClose();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [anchorRef, detailKey, onClose, open, vendorMenuOpen]);

  if (!open || typeof document === "undefined") return null;

  const togglePin = (key: string) => {
    setPinnedKeys((current) => {
      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [key, ...current];
      writeStringList(PINNED_MODELS_STORAGE_KEY, next);
      return next;
    });
  };

  const selectModel = (key: string) => {
    if (modelByKey.has(key)) {
      const nextRecent = [key, ...recentKeys.filter((item) => item !== key)].slice(
        0,
        MAX_RECENT_MODELS,
      );
      setRecentKeys(nextRecent);
      writeStringList(RECENT_MODELS_STORAGE_KEY, nextRecent);
    }
    setSelectedModelKey(key);
    setModelSearchKeyword("");
    onClose();
  };

  const moveActive = (offset: number) => {
    if (orderedKeys.length === 0) return;
    const index = orderedKeys.indexOf(activeKey);
    const next = orderedKeys[Math.max(0, Math.min(orderedKeys.length - 1, index + offset))];
    setActiveKey(next);
    requestAnimationFrame(() =>
      listRef.current
        ?.querySelector<HTMLElement>(`[data-model-key="${CSS.escape(next)}"]`)
        ?.scrollIntoView({ block: "nearest" }),
    );
  };

  const showFilterBar = hasImageModels || vendors.length > 1;
  const quickModels = pinnedModels.length > 0 ? pinnedModels : recentModels;
  const quickLabel = pinnedModels.length > 0 ? "常用置顶" : "最近使用";
  const surfaceClassName =
    "border border-black/[0.08] bg-[var(--chat-popover-bg)] shadow-[0_14px_44px_rgba(15,23,42,0.14),0_2px_10px_rgba(15,23,42,0.06)] dark:border-white/[0.11] dark:shadow-[0_20px_56px_rgba(0,0,0,0.58)]";

  return createPortal(
    <>
      {sheet && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}
      <div
        aria-label={detailModel ? "模型资料" : "选择模型"}
        className={cn(
          "fixed z-[61] flex flex-col overflow-hidden",
          surfaceClassName,
          sheet
            ? "inset-x-0 bottom-0 animate-[fade-up_220ms_cubic-bezier(0.22,1,0.36,1)] rounded-t-2xl border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)]"
            : "animate-[menu-in_150ms_cubic-bezier(0.22,1,0.36,1)] rounded-xl",
        )}
        ref={panelRef}
        role="dialog"
        style={
          sheet
            ? { height: placement?.height }
            : {
                height: placement?.height,
                left: placement?.left,
                top: placement?.top,
                visibility: placement ? "visible" : "hidden",
                width: LIST_WIDTH,
                maxWidth: `calc(100vw - ${MARGIN * 2}px)`,
              }
        }
      >
        {sheet && !detailModel && (
          <div className="flex shrink-0 items-center justify-center pt-2 pb-0.5">
            <span aria-hidden="true" className="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20" />
          </div>
        )}

        <div
          className="shrink-0 space-y-2 border-b border-black/[0.06] px-2.5 py-2.5 dark:border-white/[0.07]"
          inert={Boolean(detailModel)}
        >
          <div className="flex items-center gap-1.5">
            <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg bg-black/[0.04] px-2.5 text-gray-400 transition-colors focus-within:bg-black/[0.055] focus-within:ring-2 focus-within:ring-primary/15 dark:bg-white/[0.06] dark:text-gray-500 dark:focus-within:bg-white/[0.08] md:h-9">
              <Search aria-hidden="true" className="shrink-0" size={14} />
              <input
                aria-activedescendant={
                  orderedKeys.includes(activeKey) ? `model-option-${activeKey}` : undefined
                }
                aria-controls="model-selector-list"
                aria-expanded="true"
                aria-label="搜索模型"
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100 dark:placeholder:text-gray-500 md:text-[13px]"
                onChange={(event) => setModelSearchKeyword(event.target.value)}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    moveActive(1);
                  } else if (event.key === "ArrowUp") {
                    event.preventDefault();
                    moveActive(-1);
                  } else if (event.key === "Enter" && orderedKeys.includes(activeKey)) {
                    event.preventDefault();
                    selectModel(activeKey);
                  } else if (event.key === "Escape") {
                    if (vendorMenuOpen) setVendorMenuOpen(false);
                    else onClose();
                  }
                }}
                placeholder="搜索模型、能力或服务商…"
                ref={searchInputRef}
                role="combobox"
                value={modelSearchKeyword}
              />
              {modelSearchKeyword && (
                <button
                  aria-label="清空搜索"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-black/[0.06] hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-gray-200"
                  onClick={() => {
                    setModelSearchKeyword("");
                    searchInputRef.current?.focus();
                  }}
                  type="button"
                >
                  <X size={13} />
                </button>
              )}
            </label>
            {sheet && (
              <IconButton
                aria-label="关闭模型选择"
                data-markai-tooltip="关闭"
                onClick={onClose}
                shape="rounded"
                size="sm"
              >
                <X size={17} />
              </IconButton>
            )}
          </div>

          {showFilterBar && (
            <div className="flex items-center gap-1.5">
              {hasImageModels ? (
                <div className="flex min-w-0 flex-1 items-center gap-0.5" role="tablist">
                  {TYPE_TABS.map((tab) => (
                    <button
                      aria-selected={typeFilter === tab.value}
                      className={cn(
                        "h-9 shrink-0 rounded-md px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:h-7",
                        typeFilter === tab.value
                          ? "bg-black/[0.065] font-medium text-gray-900 dark:bg-white/[0.1] dark:text-gray-100"
                          : "text-gray-500 hover:bg-black/[0.035] hover:text-gray-800 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200",
                      )}
                      key={tab.value}
                      onClick={() => setTypeFilter(tab.value)}
                      role="tab"
                      type="button"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="min-w-0 flex-1 text-[11px] text-gray-400 dark:text-gray-500">
                  共 {orderedModels.length} 个可用模型
                </div>
              )}
              {vendors.length > 1 && (
                <div className="relative shrink-0">
                  <button
                    aria-expanded={vendorMenuOpen}
                    aria-haspopup="listbox"
                    className={cn(
                      "flex h-9 max-w-[152px] items-center gap-1.5 rounded-md px-2 text-xs text-gray-600 transition-colors hover:bg-black/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:text-gray-300 dark:hover:bg-white/[0.07] md:h-7",
                      vendorMenuOpen && "bg-black/[0.055] dark:bg-white/[0.08]",
                    )}
                    onClick={() => setVendorMenuOpen((value) => !value)}
                    type="button"
                  >
                    {activeVendor?.slug && <VendorIcon size={15} slug={activeVendor.slug} />}
                    <span className="truncate">{activeVendor?.label || "全部厂商"}</span>
                    <ChevronDown
                      className={cn(
                        "shrink-0 text-gray-400 transition-transform duration-150",
                        vendorMenuOpen && "rotate-180",
                      )}
                      size={13}
                    />
                  </button>
                  {vendorMenuOpen && (
                    <div
                      className={cn(
                        "absolute right-0 top-[calc(100%+4px)] z-30 max-h-72 w-52 animate-[menu-in_120ms_cubic-bezier(0.22,1,0.36,1)] overflow-y-auto rounded-xl p-1",
                        surfaceClassName,
                      )}
                      role="listbox"
                      aria-label="按厂商筛选"
                    >
                      {[
                        { count: availableModels.length, key: "all", label: "全部厂商", slug: "" },
                        ...vendors,
                      ].map((vendor) => (
                        <button
                          aria-selected={vendorFilter === vendor.key}
                          className={cn(
                            "flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] text-gray-700 transition-colors hover:bg-black/[0.045] dark:text-gray-200 dark:hover:bg-white/[0.07] md:h-8",
                            vendorFilter === vendor.key &&
                              "bg-primary/[0.06] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-white",
                          )}
                          key={vendor.key}
                          onClick={() => {
                            setVendorFilter(vendor.key);
                            setVendorMenuOpen(false);
                          }}
                          role="option"
                          type="button"
                        >
                          {vendor.slug ? (
                            <VendorIcon size={16} slug={vendor.slug} />
                          ) : (
                            <span className="h-4 w-4 shrink-0 rounded-full bg-black/[0.08] dark:bg-white/15" />
                          )}
                          <span className="min-w-0 flex-1 truncate">{vendor.label}</span>
                          <span className="font-jakarta text-[11px] tabular-nums text-gray-400 dark:text-gray-500">
                            {vendor.count}
                          </span>
                          <Check
                            className={cn(
                              "shrink-0 text-primary",
                              vendorFilter !== vendor.key && "opacity-0",
                            )}
                            size={13}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {quickModels.length > 0 && (
            <div className="pt-0.5">
              <div className="mb-1.5 flex items-center gap-1 px-0.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                <Pin aria-hidden="true" size={11} />
                <span>{quickLabel}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickModels.map((model) => {
                  const key = getModelKey(model);
                  const name = model.presentation?.displayName || getModelDisplayName(model.id);
                  const selected = key === selectedModelKey;
                  return (
                    <button
                      key={`quick-${key}`}
                      type="button"
                      onClick={() => selectModel(key)}
                      onMouseEnter={() => setActiveKey(key)}
                      aria-label={`选择${quickLabel}模型 ${name}`}
                      data-markai-tooltip={`${model.id} · ${providerNames[model.provider] || model.provider}`}
                      className={cn(
                        "flex min-h-9 max-w-[180px] items-center gap-1.5 rounded-lg px-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:min-h-7",
                        selected
                          ? "bg-primary/[0.08] font-medium text-gray-950 dark:bg-white/[0.12] dark:text-white"
                          : "bg-black/[0.035] text-gray-700 hover:bg-black/[0.06] hover:text-gray-950 dark:bg-white/[0.05] dark:text-gray-200 dark:hover:bg-white/[0.09] dark:hover:text-white",
                      )}
                    >
                      <ModelBrandIcon model={model.id} provider={model.provider} size={15} />
                      <span className="truncate font-jakarta text-[12px]">{name}</span>
                      {selected && (
                        <Check aria-hidden="true" className="shrink-0 text-primary" size={12} strokeWidth={2.4} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div
          aria-label="可用模型"
          className="markai-scrollbar-auto-hide min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5"
          id="model-selector-list"
          inert={Boolean(detailModel)}
          ref={listRef}
          role="listbox"
        >
          {matchingOptions.length > 0 && (
            <div className="mb-1.5 space-y-0.5">
              {matchingOptions.map((option) => {
                const selected = option.key === selectedModelKey;
                return (
                  <button
                    key={option.key}
                    id={`model-option-${option.key}`}
                    data-model-key={option.key}
                    data-model-selected={selected}
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    type="button"
                    onClick={() => selectModel(option.key)}
                    onMouseEnter={() => setActiveKey(option.key)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors",
                      selected
                        ? "bg-primary/[0.06] text-gray-950 dark:bg-white/[0.09] dark:text-white"
                        : activeKey === option.key
                          ? "bg-black/[0.04] text-gray-900 dark:bg-white/[0.055] dark:text-gray-100"
                          : "text-gray-700 hover:bg-black/[0.04] dark:text-gray-200 dark:hover:bg-white/[0.055]",
                    )}
                  >
                    <SlidersHorizontal size={18} className="shrink-0 text-gray-400 dark:text-gray-500" />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate", selected && "font-medium")}>
                        {option.label}
                      </span>
                      {option.description && (
                        <span className="block truncate text-[11.5px] text-gray-400 dark:text-gray-500">
                          {option.description}
                        </span>
                      )}
                    </span>
                    <Check
                      aria-hidden="true"
                      className={cn("shrink-0 text-primary", !selected && "opacity-0")}
                      size={14}
                      strokeWidth={2.2}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {sections.length === 0 && matchingOptions.length === 0 && (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <p className="text-sm text-gray-500 dark:text-gray-400">没有匹配的模型</p>
              <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                换个关键词或筛选条件试试
              </p>
            </div>
          )}

          {sections.map((section) => (
            <div key={section.key} role="group" aria-label={section.label}>
              {sections.length > 1 && (
                <p className="px-2.5 pb-1 pt-2.5 text-[11px] font-semibold tracking-wide text-gray-500 first:pt-1 dark:text-gray-400">
                  {section.label}
                </p>
              )}
              {section.groups.map((group) => (
                <div className="mb-2 last:mb-0" key={`${section.key}-${group.key}`}>
                  <div className="flex items-center gap-1.5 px-2.5 pb-1 pt-2 first:pt-1">
                    <ProviderBrandIcon
                      className="text-[10px] leading-none text-gray-400 dark:text-gray-500"
                      name={group.label}
                      provider={group.key}
                      size={13}
                    />
                    <span className="min-w-0 truncate text-[11px] font-medium text-gray-400 dark:text-gray-500">
                      {group.label}
                    </span>
                    <span className="font-jakarta text-[10.5px] tabular-nums text-gray-400/70 dark:text-gray-500/80">
                      {group.models.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {group.models.map((model) => {
                      const key = getModelKey(model);
                      const name =
                        model.presentation?.displayName || getModelDisplayName(model.id);
                      const selected = key === selectedModelKey;
                      const pinned = pinnedKeys.includes(key);
                      const metadata = getConfiguredModelMetadata(model);
                      const imageModel = isImageGenerationModel(model.id);
                      const brief = getModelBrief(model, metadata, imageModel);
                      const contextLabel = hasKnownContextWindow(metadata)
                        ? formatContextWindow(metadata.contextWindowTokens)
                        : null;
                      const priceLabel = formatCompactPrice(metadata?.pricing);
                      const perMessage = perMessageCredits(credits, key);
                      const creditLabel =
                        !priceLabel && credits && credits.tier !== "free" && perMessage !== null
                          ? credits.unlimited || perMessage === 0
                            ? "免费"
                            : `${formatCredits(perMessage)} cr`
                          : null;
                      const secondaryMeta = priceLabel || creditLabel;

                      return (
                        <div
                          className={cn(
                            "group/row flex min-w-0 items-center rounded-lg transition-colors",
                            selected
                              ? "bg-primary/[0.06] dark:bg-white/[0.09]"
                              : key === activeKey
                                ? "bg-black/[0.04] dark:bg-white/[0.055]"
                                : "hover:bg-black/[0.035] dark:hover:bg-white/[0.05]",
                          )}
                          key={key}
                          role="none"
                        >
                          <button
                            aria-label={`${name} · ${group.label}`}
                            aria-selected={selected}
                            className="flex min-h-[54px] min-w-0 flex-1 items-center gap-2.5 rounded-lg py-2 pl-2.5 pr-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:min-h-[50px] md:py-1.5"
                            data-model-key={key}
                            data-model-selected={selected}
                            id={`model-option-${key}`}
                            onClick={() => selectModel(key)}
                            onMouseEnter={() => setActiveKey(key)}
                            role="option"
                            tabIndex={-1}
                            type="button"
                          >
                            <ModelBrandIcon model={model.id} provider={model.provider} size={22} />
                            <span className="min-w-0 flex-1">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span
                                  data-markai-tooltip={model.id}
                                  className={cn(
                                    "min-w-0 truncate font-jakarta text-[13px] leading-4.5",
                                    selected
                                      ? "font-semibold text-gray-950 dark:text-white"
                                      : "font-medium text-gray-800 dark:text-gray-200",
                                  )}
                                >
                                  {name}
                                </span>
                                {isNewModel(model.presentation, now) && (
                                  <span className="shrink-0 rounded bg-blue-500/10 px-1 text-[10px] font-medium leading-4 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300">
                                    新
                                  </span>
                                )}
                                {isProOnly(credits, key) && (
                                  <span
                                    aria-label="会员专享模型"
                                    className="shrink-0 rounded bg-amber-500/10 px-1 font-jakarta text-[10px] font-medium leading-4 text-amber-600 dark:bg-amber-400/15 dark:text-amber-300"
                                    data-markai-tooltip="会员专享，升级套餐后可用"
                                  >
                                    Pro
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate text-[11.5px] leading-4 text-gray-400 dark:text-gray-500">
                                {brief}
                              </span>
                            </span>

                            <span className="ml-1 flex shrink-0 items-center gap-2">
                              {(contextLabel || secondaryMeta) && (
                                <span className="flex flex-col items-end justify-center font-jakarta text-[11px] leading-4 tabular-nums text-gray-400 dark:text-gray-500">
                                  {contextLabel && <span>{contextLabel}</span>}
                                  {secondaryMeta && (
                                    <span className="text-[10.5px] opacity-80">{secondaryMeta}</span>
                                  )}
                                </span>
                              )}
                              <Check
                                aria-hidden="true"
                                className={cn(
                                  "shrink-0 text-primary",
                                  !selected && "opacity-0",
                                )}
                                size={14}
                                strokeWidth={2.2}
                              />
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center pr-1">
                            <IconButton
                              aria-label={pinned ? `取消置顶 ${name}` : `置顶 ${name}`}
                              aria-pressed={pinned}
                              className={cn(
                                "h-10 w-10 transition-opacity md:h-7 md:w-7",
                                pinned
                                  ? "text-primary opacity-100"
                                  : "text-gray-400 opacity-100 md:opacity-0 md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100",
                              )}
                              data-markai-tooltip={pinned ? "取消置顶" : "置顶常用"}
                              onClick={() => togglePin(key)}
                              shape="rounded"
                              size="xs"
                            >
                              <Pin
                                aria-hidden="true"
                                className={cn(pinned && "fill-current")}
                                size={13}
                              />
                            </IconButton>
                            {(sheet || placement?.detailLeft == null) && (
                              <IconButton
                                aria-label={`查看 ${name} 的模型资料`}
                                className="h-10 w-10 md:h-7 md:w-7"
                                data-markai-tooltip="模型资料与评测"
                                onClick={() => setDetailKey(key)}
                                shape="rounded"
                                size="xs"
                              >
                                <Info aria-hidden="true" size={14} />
                              </IconButton>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        {detailModel && (
          <div className="absolute inset-0 flex flex-col bg-[var(--chat-popover-bg)]">
            <div className="flex shrink-0 items-center gap-2 border-b border-black/[0.06] px-2.5 py-2 dark:border-white/[0.08]">
              <IconButton
                aria-label="返回模型列表"
                autoFocus
                data-markai-tooltip="返回模型列表"
                onClick={() => setDetailKey(null)}
                shape="rounded"
                size="sm"
              >
                <ArrowLeft aria-hidden="true" size={17} />
              </IconButton>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                模型资料
              </span>
              {sheet && (
                <IconButton
                  aria-label="关闭模型资料"
                  data-markai-tooltip="关闭"
                  onClick={onClose}
                  shape="rounded"
                  size="sm"
                >
                  <X size={17} />
                </IconButton>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <ModelDetailCard model={detailModel} />
            </div>
            <div className="shrink-0 border-t border-black/[0.06] p-3 dark:border-white/[0.08]">
              <button
                className="h-11 w-full rounded-lg bg-primary text-sm font-medium text-[var(--color-on-primary)] transition-opacity hover:opacity-90"
                onClick={() => selectModel(getModelKey(detailModel))}
                type="button"
              >
                使用此模型
              </button>
            </div>
          </div>
        )}
      </div>

      {!sheet && placement?.detailLeft != null && activeModel && (
        <div
          className={cn(
            "markai-scrollbar-auto-hide fixed z-[61] overflow-y-auto overscroll-contain rounded-xl",
            surfaceClassName,
          )}
          ref={detailRef}
          style={{
            left: placement.detailLeft,
            maxHeight: `calc(100dvh - ${MARGIN * 2}px)`,
            top: MARGIN,
            width: DETAIL_WIDTH,
          }}
        >
          <ModelDetailCard model={activeModel} />
        </div>
      )}
    </>,
    document.body,
  );
}
