"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import type { ConfiguredModel } from "@/lib/chat/types";
import { getModelDisplayName, getModelKey } from "@/lib/chat/helpers";
import { getNewModels, getNewModelToken, hasUndismissedModels } from "@/lib/model-presentation";
import { useModelPresentationTime } from "@/hooks/useModelPresentationTime";
import { cn } from "@/lib/utils";
import { IconButton } from "@/components/ui/IconButton";
import { ModelBrandIcon } from "./ModelBrandIcon";

const STORAGE_KEY = "markai:dismissed-model-launches";

export function NewModelsBar({
  models,
  selectedModelKey,
  onSelect,
}: {
  models: ConfiguredModel[];
  selectedModelKey: string;
  onSelect: (key: string) => void;
}) {
  const now = useModelPresentationTime(models);
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  useEffect(() => {
    const read = () => {
      try {
        const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        setDismissed(Array.isArray(value) ? value.filter((item) => typeof item === "string") : []);
      } catch {
        setDismissed([]);
      }
    };
    read();
    const sync = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) read();
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const modelsToShow = getNewModels(models, now);
  if (dismissed === null || !modelsToShow.length || !hasUndismissedModels(modelsToShow, dismissed))
    return null;

  return (
    <div
      className="mt-2.5 flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-black/[0.06] bg-black/[0.02] px-2.5 py-1 text-sm dark:border-white/[0.07] dark:bg-white/[0.03] md:min-h-10"
      aria-label="上新模型"
    >
      <span className="shrink-0 rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-medium text-blue-600 dark:bg-blue-400/15 dark:text-blue-300">
        上新
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {modelsToShow.map((model) => {
          const key = getModelKey(model);
          const name = model.presentation?.displayName || getModelDisplayName(model.id);
          const selected = key === selectedModelKey;
          return (
            <button
              type="button"
              key={key}
              aria-label={`选择 ${name}（${model.provider}）`}
              aria-pressed={selected}
              data-markai-tooltip={`${model.id} · ${model.provider}`}
              onClick={() => onSelect(key)}
              className={cn(
                "flex min-h-10 max-w-[200px] shrink-0 items-center gap-1.5 rounded-lg px-2 text-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:text-gray-300 md:min-h-7",
                selected
                  ? "bg-primary/[0.08] font-medium text-gray-950 dark:bg-white/[0.1] dark:text-white"
                  : "hover:bg-black/[0.045] hover:text-gray-950 dark:hover:bg-white/[0.07] dark:hover:text-white",
              )}
            >
              <ModelBrandIcon model={model.id} provider={model.provider} size={17} />
              <span className="truncate font-jakarta text-[12.5px]">{name}</span>
              {selected && <Check aria-hidden="true" className="shrink-0 text-primary" size={12} strokeWidth={2.4} />}
            </button>
          );
        })}
      </div>
      <IconButton
        aria-label="关闭本批上新"
        data-markai-tooltip="关闭本批上新"
        shape="rounded"
        size="xs"
        className="shrink-0"
        onClick={() => {
          const next = [...new Set([...dismissed, ...modelsToShow.map(getNewModelToken)])];
          setDismissed(next);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
          } catch {
            /* Remains closed for this visit. */
          }
        }}
      >
        <X size={14} />
      </IconButton>
    </div>
  );
}
