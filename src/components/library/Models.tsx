import { type ReactNode, useState, useLayoutEffect, useRef } from "react";
import { Atom, Check, ChevronDown, Eye, Image, LayoutGrid, Star, Wrench } from "lucide-react";
import { toast } from "sonner";
import { matchesModel } from "@/lib/model-search";
import { useAvailableModels, useProviders } from "@/stores/providers";
import { type Model } from "@/data/catalog";
import { ProviderMark } from "@/components/ui/Identity";
import { IconButton, Menu, MenuItem } from "@/components/ui/Controls";
import { currentOptions, setOptions, useChat } from "@/stores/chat";
import { favorite, setPrefs, useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { Filters } from "./Filters";

const capabilities = [
  ["推理", Atom],
  ["视觉", Eye],
  ["工具", Wrench],
  ["绘图", Image],
] as const;
function ModelRow({ model, current }: { model: Model; current: boolean }) {
  const starred = useSettings((p) => p.favorites.includes(model.id));
  const isDefault = useSettings((p) => p.defaultModel === model.id);
  const [expanded, setExpanded] = useState(false);
  function choose() {
    setOptions({ modelId: model.id });
    ui.navigate("chats");
    ui.focus();
    toast("当前对话使用 " + model.name);
  }
  return (
    <article className="model-row">
      <div className="library-line">
        <button
          className="library-entry"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="flex-one">
            <span className="row model-library-title">
              <b className="latin truncate">{model.name}</b>
              {isDefault && <span className="model-chip">默认</span>}
              <ChevronDown className="disclose muted" size={13} />
            </span>
            <span className="row model-facts">
              {!model.image && <span className="item-subtitle">{model.context}K 上下文</span>}
              {capabilities.map(
                ([name, Icon]) =>
                  model.features.includes(name) && (
                    <span className="trait" key={name} data-trait={name}>
                      <Icon size={13} />
                      {name}
                    </span>
                  ),
              )}
            </span>
          </span>
        </button>
        <IconButton
          icon={Star}
          className="star-button"
          active={starred}
          label={(starred ? "取消收藏 " : "收藏 ") + model.name}
          onClick={() => favorite(model.id)}
          size={16}
        />
        <button
          className={current ? "plain-btn selected-model" : "btn sm choose-model"}
          onClick={choose}
        >
          {current ? (
            <>
              <Check size={15} />
              使用中
            </>
          ) : (
            "使用"
          )}
        </button>
      </div>
      {expanded && (
        <div className="tool-sample">
          <div className="flex-one">
            <p>{model.description}</p>
          </div>
          <button
            className="btn sm"
            disabled={isDefault}
            onClick={() => {
              setPrefs({ defaultModel: model.id });
              toast.success("已设为新对话默认模型");
            }}
          >
            {isDefault ? "默认模型" : "设为默认"}
          </button>
        </div>
      )}
    </article>
  );
}
export function ModelCount() {
  const count = useAvailableModels().length;
  return <span className="library-total">{count} 个型号</span>;
}
export function Models({ query, children }: { query: string; children: ReactNode }) {
  const models = useAvailableModels();
  const [tab, setTab] = useState("全部");
  const [filter, setFilter] = useState("");
  const toolbar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    toolbar.current?.closest(".library-scroll")?.scrollTo(0, 0);
  }, [query, tab, filter]);
  const brands = useProviders((s) => s.providers);
  const visible = new Set(models.map((m) => m.id));
  const groups = brands.filter((g) => g.models.some((m) => visible.has(m.id)));
  const selected = groups.find((g) => g.id === filter);
  const favorites = useSettings((p) => p.favorites);
  const { autoModel, modelId: current } = useChat(currentOptions);
  const items = models.filter(
    (m) =>
      (tab === "全部" ||
        (tab === "收藏" && favorites.includes(m.id)) ||
        m.features.includes(tab)) &&
      matchesModel(m, query),
  );
  const results = new Set(items.map((m) => m.id));
  return (
    <>
      <div className="catalog-toolbar" ref={toolbar}>
        {children}
        <Filters
          value={tab}
          items={["全部", "收藏", "工具", "视觉", "推理", "绘图"]}
          change={setTab}
        >
          <Menu
            className="manufacturer-menu"
            trigger={
              <button
                className="btn sm brand-filter"
                aria-label={"筛选厂商，" + (selected?.name ?? "全部厂商")}
              >
                {selected ? (
                  <ProviderMark logo={selected.logo} size={16} color={selected.color} />
                ) : (
                  <LayoutGrid size={15} />
                )}
                <span className="truncate">{selected?.name ?? "全部厂商"}</span>
                <ChevronDown size={13} />
              </button>
            }
          >
            <MenuItem icon={LayoutGrid} onSelect={() => setFilter("")} checked={!selected}>
              全部厂商
            </MenuItem>
            <div className="menu-divider" />
            {groups.map((g) => (
              <MenuItem key={g.id} onSelect={() => setFilter(g.id)} checked={selected === g}>
                <span className="row">
                  <ProviderMark logo={g.logo} size={17} color={g.color} />
                  {g.name}
                </span>
              </MenuItem>
            ))}
          </Menu>
        </Filters>
      </div>
      {(selected ? [selected] : groups).map((g) => {
        const shown = g.models.filter((m) => results.has(m.id));
        if (!shown.length) return null;
        return (
          <details
            key={[g.id, filter, tab, query].join(":")}
            open
            className="model-family"
            aria-label={g.name}
          >
            <summary>
              <h2 className="row">
                <ProviderMark logo={g.logo} color={g.color} size={24} />
                {g.name}
                <span>{shown.length}</span>
              </h2>
              <ChevronDown size={15} aria-hidden="true" />
            </summary>
            {shown.map((m) => (
              <ModelRow key={m.id} model={m} current={!autoModel && current === m.id} />
            ))}
          </details>
        );
      })}
      {!(selected ? selected.models.some((m) => results.has(m.id)) : items.length) && (
        <div className="empty">
          {tab === "收藏" && !query ? "点击模型旁的星标添加收藏" : "没有符合条件的模型"}
          {selected && (
            <button className="link" onClick={() => setFilter("")}>
              查看全部厂商
            </button>
          )}
        </div>
      )}
    </>
  );
}
