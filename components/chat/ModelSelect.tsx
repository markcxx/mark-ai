"use client";

import { useRef, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { ConfiguredModel } from "@/lib/chat/types";
import { getModelDisplayName, getModelKey } from "@/lib/chat/helpers";
import { cn } from "@/lib/utils";
import { ModelBrandIcon } from "./ModelBrandIcon";
import { ModelSelectorDialog, type ModelSelectionOption } from "./ModelSelectorDialog";

/** Form field using the same searchable picker, grouping and model details as the composer. */
export function ModelSelect({
  value,
  onChange,
  models,
  providerNames,
  options,
  loading = false,
  label = "选择模型",
}: {
  value: string;
  onChange: (value: string) => void;
  models: ConfiguredModel[];
  providerNames: Record<string, string>;
  options?: ModelSelectionOption[];
  loading?: boolean;
  label?: string;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const selected = models.find((model) => getModelKey(model) === value);
  const option = options?.find((item) => item.key === value);
  const name = selected
    ? selected.presentation?.displayName || getModelDisplayName(selected.id)
    : option?.label || value || "选择模型";

  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-label={`${label}：${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg border border-black/[0.09] bg-[var(--chat-panel-bg)] px-3 py-2 text-left text-sm transition-colors hover:border-black/[0.16] hover:bg-black/[0.015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:border-white/[0.11] dark:hover:border-white/[0.2] dark:hover:bg-white/[0.03] sm:w-[300px]",
          open && "border-primary/40 ring-2 ring-primary/15 dark:border-white/25 dark:ring-white/[0.08]",
        )}
        onClick={() => setOpen((current) => !current)}
      >
        {selected ? (
          <ModelBrandIcon model={selected.id} provider={selected.provider} size={20} />
        ) : (
          <SlidersHorizontal size={18} className="shrink-0 text-gray-400 dark:text-gray-500" />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-[13.5px] leading-5 text-gray-900 dark:text-gray-100",
              selected && "font-jakarta font-medium",
            )}
          >
            {name}
          </span>
          {selected && (
            <span className="block truncate text-[11.5px] leading-4 text-gray-400 dark:text-gray-500">
              {providerNames[selected.provider] || selected.provider}
            </span>
          )}
          {loading && (
            <span className="block text-[11.5px] leading-4 text-gray-400 dark:text-gray-500">
              正在加载模型…
            </span>
          )}
        </span>
        <ChevronDown
          size={14}
          className={cn(
            "shrink-0 text-gray-400 transition-transform duration-150 dark:text-gray-500",
            open && "rotate-180",
          )}
        />
      </button>
      <ModelSelectorDialog
        anchorRef={anchor}
        open={open}
        onClose={() => {
          setOpen(false);
          setKeyword("");
        }}
        availableModels={models}
        providerNames={providerNames}
        selectedModelKey={value}
        setSelectedModelKey={onChange}
        modelSearchKeyword={keyword}
        setModelSearchKeyword={setKeyword}
        selectionOptions={options}
      />
    </>
  );
}
