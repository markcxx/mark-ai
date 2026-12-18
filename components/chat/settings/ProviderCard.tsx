"use client";

import { BadgeCheck } from "lucide-react";
import AppImage from "@/components/ui/AppImage";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { ProviderBrandIcon } from "../ModelBrandIcon";

export function ProviderWordmark({
  name,
  provider,
  large = false,
}: {
  name: string;
  provider: string;
  large?: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {provider === "markai" ? (
        <AppImage
          alt="MarkAI"
          height={large ? 28 : 22}
          src="/images/markai.svg"
          width={large ? 28 : 22}
        />
      ) : (
        <ProviderBrandIcon name={name} provider={provider} size={large ? 28 : 22} />
      )}
      <span
        className={`${large ? "text-xl" : "text-sm"} truncate font-jakarta font-semibold text-gray-900 dark:text-gray-100`}
      >
        {name}
      </span>
    </span>
  );
}

function BrandProviderCard({
  description,
  onSelect,
}: {
  description: string;
  onSelect: () => void;
}) {
  return (
    <article className="min-h-[164px] min-w-0 rounded-xl border border-gray-200/90 bg-[var(--chat-panel-bg)] p-4 transition-colors hover:border-gray-300 dark:border-white/[0.1] dark:hover:border-white/20">
      <button
        aria-label="查看 MarkAI 服务"
        className="flex h-full w-full flex-col items-start justify-between text-left"
        onClick={onSelect}
        type="button"
      >
        <div className="w-full">
          <div className="flex items-center justify-between gap-2">
            <ProviderWordmark name="MarkAI" provider="markai" />
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
              <BadgeCheck aria-hidden="true" size={12} />
              官方服务
            </span>
          </div>
          <p className="mt-3 line-clamp-3 text-xs leading-5 text-gray-500 dark:text-gray-400">
            {description}
          </p>
        </div>
        <span className="mt-4 text-xs text-gray-400">由站点管理员维护</span>
      </button>
    </article>
  );
}

export function ProviderCard({
  name,
  id,
  description,
  enabled,
  disabled,
  onSelect,
  onToggle,
}: {
  name: string;
  id: string;
  description: string;
  enabled: boolean;
  disabled: boolean;
  onSelect: () => void;
  onToggle: (value: boolean) => void;
}) {
  if (id === "markai") return <BrandProviderCard description={description} onSelect={onSelect} />;
  return (
    <article className="flex min-h-[164px] min-w-0 flex-col justify-between rounded-xl border border-gray-200/80 bg-[var(--chat-panel-bg)] p-4 transition-colors hover:border-gray-300 dark:border-white/[0.08] dark:hover:border-white/20">
      <button className="block w-full text-left" onClick={onSelect} type="button">
        <ProviderWordmark name={name} provider={id} />
        <p
          className="mt-3 line-clamp-2 min-h-10 text-xs leading-5 text-gray-500 dark:text-gray-400"
          data-markai-tooltip={description}
        >
          {description}
        </p>
      </button>
      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3 dark:border-white/[0.06]">
        <span className="text-[11px] text-gray-400">{enabled ? "已启用" : "未启用"}</span>
        <ToggleSwitch
          aria-label={`启用 ${name}`}
          checked={enabled}
          disabled={disabled}
          onChange={onToggle}
        />
      </div>
    </article>
  );
}
