import { matchesModel } from "@/lib/model-search";
import { useRef, useState } from "react";
import { Search } from "lucide-react";
import { ModelIcon } from "@/components/ui/Identity";
import { MenuItem } from "@/components/ui/Controls";
import { regenerate, useChat } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { useAvailableModels } from "@/stores/registry";

// Keep the full catalog out of each message's render tree until the submenu opens.
export function RetryModels({
  turnId,
  modelId,
  image,
}: {
  turnId: string;
  modelId: string;
  image: boolean;
}) {
  const [query, search] = useState("");
  const models = useAvailableModels();
  const favorite = useSettings((s) => s.favorites);
  const busy = useChat((s) => !!s.run);
  const list = useRef<HTMLDivElement>(null);
  const rows = models
    .filter((m) => !!m.image === image && matchesModel(m, query))
    .toSorted((a, b) => Number(favorite.includes(b.id)) - Number(favorite.includes(a.id)));
  return (
    <div className="retry-models" ref={list}>
      <label className="row">
        <Search size={14} />
        <input
          type="search"
          aria-label="搜索回答模型"
          className="flex-one"
          placeholder="搜索名称、ID 或厂商"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            e.target.closest(".sub-menu")?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" || e.key === "Tab") return;
            e.stopPropagation();
            if (e.nativeEvent.isComposing) return;
            const first = list.current?.querySelector<HTMLElement>('[role="menuitem"]');
            if (e.key === "Enter" || e.key === "ArrowDown") {
              e.preventDefault();
              if (e.key === "Enter") first?.click();
              else first?.focus();
            }
          }}
        />
      </label>
      {rows.map((model) => (
        <MenuItem
          key={model.id}
          checked={model.id === modelId}
          disabled={busy}
          onSelect={() => regenerate(turnId, model.id)}
        >
          <span className="row">
            <ModelIcon id={model.id} size={18} />
            <span className="flex-one">
              <span className="truncate latin">{model.name}</span>
              <small className="caption truncate">
                {model.family} · {model.image ? "绘图" : model.context + "K"}
              </small>
            </span>
          </span>
        </MenuItem>
      ))}
      {!rows.length && <div className="empty">没有匹配的模型</div>}
    </div>
  );
}
