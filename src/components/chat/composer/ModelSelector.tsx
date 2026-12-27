import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Atom,
  Check,
  ChevronDown,
  Info,
  LayoutGrid,
  Search,
  Sparkles,
  Settings2,
  Star,
  X,
} from "lucide-react";
import { useAvailableModels, useProviders } from "@/stores/providers";
import { getModel, type Model } from "@/data/catalog";
import { Hint, IconButton, Popover, Segments } from "@/components/ui/Controls";
import { Peek } from "@/components/ui/Peek";
import { ModelIcon, ProviderMark } from "@/components/ui/Identity";
import { currentOptions, setOptions, useChat } from "@/stores/chat";
import { favorite, useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { matchesModel } from "@/lib/model-search";
import { ModelDetail } from "./ModelDetail";

const modes = [
  ["quick", "快速"],
  ["auto", "自动"],
  ["deep", "深度"],
] as const;
type SelectProps = { current: Model; choose: (model: Model) => void };
function ModelList({ current, choose }: SelectProps) {
  const models = useAvailableModels();
  const ids = new Set(models.map((m) => m.id));
  const providers = useProviders((s) => s.providers).filter((p) =>
    p.models.some((m) => ids.has(m.id)),
  );
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("全部");
  const [detail, setDetail] = useState<Model | null>(null);
  const [index, setIndex] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const returnTo = useRef(current.id);
  const favorites = useSettings((p) => p.favorites);
  const { thinking, autoModel } = useChat(currentOptions);
  const searchTerm = query.trim().toLowerCase();
  const selected = providers.find((p) => p.id === scope);
  const scopedIds = new Set(selected?.models.map((m) => m.id));
  const list = models.filter((model) => {
    const inScope =
      scope === "全部" ||
      scopedIds.has(model.id) ||
      (scope === "收藏" && favorites.includes(model.id));
    return inScope && matchesModel(model, searchTerm);
  });
  const rail = [
    { id: "全部", name: "全部", logo: "" },
    { id: "收藏", name: "收藏", logo: "" },
    ...providers,
  ];
  // Restore the selected model on open and the inspected row when going back.
  // Center inside the list only, so the conversation never scrolls with it.
  useLayoutEffect(() => {
    if (!detail) {
      const rail = railRef.current;
      const selected = rail?.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (rail && selected) {
        const top = selected.getBoundingClientRect().top - rail.getBoundingClientRect().top;
        if (top < 0 || top + selected.offsetHeight > rail.clientHeight)
          rail.scrollTop += top - (rail.clientHeight - selected.offsetHeight) / 2;
      }
    }
  }, [scope, detail]);
  useLayoutEffect(() => {
    const view = listRef.current;
    if (detail || !view) return;
    const row = Array.from(view.querySelectorAll<HTMLElement>(".model-option")).find(
      (el) => el.dataset.model === returnTo.current,
    );
    if (row) {
      const y = row.getBoundingClientRect().top - view.getBoundingClientRect().top;
      if (y < 30 || y + row.offsetHeight > view.clientHeight)
        view.scrollTop += y - (view.clientHeight - row.offsetHeight) / 2;
    }
  }, [detail]);
  useEffect(() => {
    if (index >= 0)
      listRef.current?.querySelector("[data-cursor=true]")?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function show(next: string) {
    setScope(next);
    setIndex(-1);
    setQuery("");
    if (!window.matchMedia("(pointer: coarse)").matches)
      search.current?.focus({ preventScroll: true });
    listRef.current?.scrollTo(0, 0);
  }
  function renderGroup(id: string, title: string, items: Model[]) {
    if (!items.length) return null;
    return (
      <div className="model-group" key={id}>
        <div className="menu-label">
          {title}
          <span>{items.length}</span>
        </div>
        {items.map((model) => {
          const saved = favorites.includes(model.id);
          const label = model.name;
          return (
            <div
              className="model-option"
              key={model.id}
              data-model={model.id}
              data-cursor={list[index]?.id === model.id}
              data-selected={!autoModel && current.id === model.id}
            >
              <Peek
                offset={64}
                trigger={
                  <button
                    className="model-pick"
                    aria-pressed={!autoModel && current.id === model.id}
                    onClick={() => choose(model)}
                  >
                    <ModelIcon id={model.id} size={18} />
                    <span className="truncate flex-one model-title">
                      <span className="truncate latin">{model.name}</span>
                    </span>
                    {!autoModel && current.id === model.id && <Check size={14} />}
                  </button>
                }
              >
                <ModelDetail model={model} />
              </Peek>
              <span className="model-window">{model.image ? "绘图" : model.context + "K"}</span>
              <IconButton
                className="model-info"
                icon={Info}
                label={"查看 " + label + " 详情"}
                size={15}
                onClick={() => {
                  returnTo.current = model.id;
                  setDetail(model);
                }}
              />
              <IconButton
                active={saved}
                className="star-button"
                icon={Star}
                size={15}
                label={saved ? "取消收藏 " + label : "收藏 " + label}
                onClick={() => {
                  favorite(model.id);
                  setIndex(-1);
                }}
              />
            </div>
          );
        })}
      </div>
    );
  }
  if (detail)
    return (
      <div className="model-expanded">
        <div className="row">
          <IconButton label="返回模型列表" icon={ArrowLeft} onClick={() => setDetail(null)} />
          <b>模型详情</b>
        </div>
        <ModelDetail model={detail} />
        <button className="btn primary" onClick={() => choose(detail)}>
          {!autoModel && detail.id === current.id ? "继续使用" : "切换到此模型"}
        </button>
      </div>
    );
  return (
    <>
      <div className="model-browser">
        <div
          className="provider-rail"
          ref={railRef}
          role="group"
          aria-label="按厂商筛选模型"
          onKeyDown={(e) => {
            const keys = ["ArrowUp", "ArrowDown", "Home", "End"];
            if (!keys.includes(e.key)) return;
            e.preventDefault();
            const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
            const current = buttons.indexOf(e.target as HTMLButtonElement);
            const index =
              e.key === "Home"
                ? 0
                : e.key === "End"
                  ? buttons.length - 1
                  : (current + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
            buttons[index]?.focus();
          }}
        >
          {rail.map(({ name, id, logo }) => {
            const brand = providers.find((p) => p.id === id);
            return (
              <Hint key={id} label={name} side="left">
                <button aria-label={name} aria-pressed={scope === id} onClick={() => show(id)}>
                  {logo ? (
                    <ProviderMark logo={logo} color={brand?.color} size={19} />
                  ) : name === "全部" ? (
                    <LayoutGrid size={17} />
                  ) : (
                    <Star size={17} />
                  )}
                </button>
              </Hint>
            );
          })}
        </div>
        <div className="model-options">
          <div className="model-search">
            <label className="row">
              <Search size={15} />
              <input
                ref={search}
                autoFocus={!window.matchMedia("(pointer: coarse)").matches}
                aria-label="搜索模型"
                value={query}
                className="flex-one"
                placeholder="模型、厂商或能力"
                onChange={(e) => {
                  setQuery(e.target.value);
                  listRef.current?.scrollTo(0, 0);
                  setIndex(-1);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || !list.length) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    choose(list[Math.max(0, index)]);
                  }
                  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    setIndex((i) =>
                      i === -1
                        ? e.key === "ArrowDown"
                          ? 0
                          : list.length - 1
                        : (i + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length,
                    );
                  }
                }}
              />
              {query && (
                <IconButton label="清空模型搜索" icon={X} onClick={() => show(scope)} size={14} />
              )}
            </label>
            <IconButton
              icon={Settings2}
              size={16}
              label="浏览模型库"
              onClick={() => ui.navigate("models")}
            />
          </div>
          <div ref={listRef} className="model-list-scroll">
            {providers.map((p) => {
              const group = list.filter((m) => m.family === p.name);
              return renderGroup(p.id, p.name, group);
            })}
            {!list.length && (
              <div className="empty">
                {scope === "收藏" && !query ? "点击模型右侧的星标添加收藏" : "没有匹配的模型"}
                <button className="link" onClick={() => show("全部")}>
                  显示全部
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {current.features.includes("推理") ? (
        <div className="effort-bar">
          <span className="row">
            <Atom size={16} className="trace-atom" />
            思考模式
          </span>
          <Segments
            label="思考模式"
            value={thinking}
            items={modes}
            onChange={(thinking) => setOptions({ thinking })}
          />
        </div>
      ) : (
        <div className="effort-bar caption">当前模型仅支持快速回答</div>
      )}
    </>
  );
}

export function ModelSelector({ minimal = false }: { minimal?: boolean }) {
  const [open, setOpen] = useState(false);
  const { modelId, thinking, autoModel } = useChat(currentOptions);
  const automatic = !!autoModel;
  const model = getModel(modelId);
  const mode = model.features.includes("推理") ? modes.find((m) => m[0] === thinking)?.[1] : null;
  const name = model.name.replace(/^Claude |^DeepSeek /, "");
  return (
    <Popover
      side="top"
      offset={9}
      align="end"
      open={open}
      onOpenChange={setOpen}
      className="model-pop"
      hint={
        automatic ? "自动选模 · 按提问内容和所需能力选择" : "切换模型与思考模式 · " + model.name
      }
      trigger={
        <button
          className="plain-btn model-selector"
          aria-label={
            "选择模型，" +
            (automatic ? "Auto，按提问自动选择" : model.name) +
            (mode ? "，" + mode : "")
          }
        >
          {automatic ? (
            <>
              {!minimal && <Sparkles className="auto-sparkles" size={15} />}
              <span className="model-auto">Auto</span>
            </>
          ) : (
            <>
              <span className="model-mini">
                <ModelIcon id={modelId} size={18} />
              </span>
              <span className="truncate latin full-name">{model.name}</span>
              <span className="truncate latin short-name">{name}</span>
              {mode && thinking === "auto" && <span className="effort-name">{mode}</span>}
            </>
          )}
          <ChevronDown size={13} />
        </button>
      }
    >
      <button
        className="auto-option menu-item"
        onClick={() => {
          setOptions({
            autoModel: true,
            modelId: useSettings.getState().defaultModel,
          });
          setOpen(false);
          ui.focus();
        }}
      >
        <Sparkles size={16} className="auto-sparkles" />
        <span className="flex-one">Auto · 自动选择合适的模型</span>
        {automatic && <Check size={14} />}
      </button>
      <ModelList
        current={model}
        choose={(m) => {
          setOptions({ modelId: m.id });
          setOpen(false);
          ui.focus();
        }}
      />
    </Popover>
  );
}
