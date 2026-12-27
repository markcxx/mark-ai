import { useEffect, useId, useState } from "react";
import { Check, ChevronDown, MessagesSquare, Server, Search } from "lucide-react";
import { useAvailableModels, useProviders } from "@/stores/providers";
import { ModelIcon, ProviderMark } from "@/components/ui/Identity";
import { Popover } from "@/components/ui/Controls";
import { matchesModel } from "@/lib/model-search";
import { publishedModels } from "@/data/providers";
import type { Model } from "@/data/catalog";
import "@/styles/theme-selector.css";
import "@/styles/model-settings.css";

interface Choice {
  key: string;
  title: string;
  model?: Model;
}
export function ModelChoice({
  value,
  label,
  change,
  recommend = [],
  filter,
  global = false,
  site = false,
}: {
  value: string;
  label: string;
  change: (v: string) => void;
  recommend?: Choice[];
  filter?: (model: Model) => boolean;
  global?: boolean;
  site?: boolean;
}) {
  const available = useAvailableModels(),
    providers = useProviders((s) => s.channels);
  const published = useProviders((s) => s.providers);
  const models = site
    ? published.flatMap((p) => p.models)
    : global
      ? providers.filter((p) => p.enabled).flatMap((p) => publishedModels(p))
      : available;
  const [open, toggle] = useState(false),
    [query, search] = useState(""),
    [cursor, point] = useState(value);
  const group = useId();
  const all: Choice[] = [
    ...recommend,
    ...models
      .filter((m) => !filter || filter(m))
      .map((model) => ({ key: model.id, title: model.name, model })),
  ];
  const selected = all.find((c) => c.key === value);
  const candidates = all.filter((c) =>
    !global && c.model
      ? matchesModel(c.model, query)
      : [c.title, c.key, c.model?.family, c.model?.features.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
  );
  const index = candidates.findIndex((c) => c.key === cursor);
  const choose = (item: Choice) => {
    change(item.key);
    toggle(false);
  };
  useEffect(() => {
    if (open && index >= 0)
      document.getElementById(group + index)?.scrollIntoView({ block: "nearest" });
  }, [group, index, open]);
  const icon = (item: Choice) =>
    item.model ? (
      global ? (
        <ProviderMark logo={item.model.logo} color={item.model.color} size={17} />
      ) : (
        <ModelIcon id={item.model.id} size={17} />
      )
    ) : item.key === "follow" ? (
      <MessagesSquare size={15} />
    ) : (
      <Server size={15} />
    );
  return (
    <Popover
      className="theme-chooser model-finder"
      align="end"
      open={open}
      onOpenChange={(next) => {
        toggle(next);
        search("");
        point(value);
      }}
      trigger={
        <button type="button" className="btn picker model-choice" aria-label={label}>
          <span className="row truncate">
            {selected && icon(selected)}
            <span className="truncate">
              {selected?.title ?? (value ? "模型不可用" : "选择模型")}
            </span>
          </span>
          <ChevronDown size={14} />
        </button>
      }
    >
      <label className="row">
        <Search size={15} />
        <input
          aria-label={"筛选" + label}
          placeholder={global ? "搜索模型或渠道" : "搜索模型或厂商"}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            point("");
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !candidates.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              choose(candidates[Math.max(index, 0)]);
            }
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const i = e.key === "ArrowUp" ? Math.max(index, 0) - 1 : index + 1;
              point(candidates[(i + candidates.length) % candidates.length].key);
            }
          }}
        />
      </label>
      <div className="theme-list">
        {candidates.map((c, i) => (
          <button
            key={c.key}
            id={group + i}
            type="button"
            className="menu-item"
            data-active={index === i}
            onClick={() => choose(c)}
          >
            {icon(c)}
            <span className="flex-one truncate">
              {c.title}
              {c.model && (
                <small className="caption truncate">
                  {c.model.family} · {c.model.image ? "绘图" : c.model.context + "K"}
                </small>
              )}
            </span>
            {value === c.key && <Check size={14} />}
          </button>
        ))}
        {!candidates.length && <div className="empty">没有匹配的模型</div>}
      </div>
    </Popover>
  );
}
