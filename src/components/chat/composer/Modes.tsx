import { useEffect, useRef, useState } from "react";
import {
  Atom,
  Check,
  Globe,
  Settings,
  Sparkle,
  Zap,
  createLucideIcon,
  type LucideIcon,
} from "lucide-react";
import { getModel } from "@/data/catalog";
import { useMatch } from "@/hooks/useViewport";
import { currentOptions, setOptions, useChat } from "@/stores/chat";
import { requireAccount } from "@/stores/runtime";
import { openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { Popover } from "@/components/ui/Controls";
import type { ThinkMode } from "@/lib/types";

export const GlobeOff = createLucideIcon("GlobeOff", [
  ["path", { d: "M5 5a10 10 0 1 0 14 14M8.5 2.64A10 10 0 0 1 21.36 15.5", key: "circle" }],
  [
    "path",
    {
      d: "M8.4 8.4Q6.7 16.4 12 22q2.45-2.9 3.55-6.45M10.2 4.35 12 2q3.12 3.56 3.85 8.25M2 12h10m5.6 0H22M2 2l20 20",
      key: "grid",
    },
  ],
]);
type Choice<Id extends string> = { id: Id; name: string; description: string; icon: LucideIcon };
const searchChoices: Choice<"off" | "auto" | "always">[] = [
  { id: "off", name: "关闭联网", icon: GlobeOff, description: "仅根据对话和已有知识回答" },
  { id: "auto", name: "自动搜索", icon: Sparkle, description: "由模型根据问题决定是否需要搜索" },
  { id: "always", name: "始终搜索", icon: Globe, description: "每次提问先检索网页或读取指定链接" },
];
const thinkingChoices: Choice<ThinkMode>[] = [
  { id: "quick", name: "快速回答", icon: Zap, description: "优先响应速度，减少推理" },
  { id: "auto", name: "自动思考", icon: Sparkle, description: "跟随当前模型的默认策略" },
  { id: "deep", name: "深度思考", icon: Atom, description: "为复杂问题投入更多推理" },
];
function ChoiceList<T extends string>({
  items,
  value,
  choose,
}: {
  items: Choice<T>[];
  value: T;
  choose: (v: T) => void;
}) {
  return (
    <div role="group">
      {items.map(({ id, name, description, icon: Icon }) => (
        <button
          className="mode-entry"
          key={id}
          aria-pressed={id === value}
          onClick={() => choose(id)}
        >
          <span className="mode-glyph">
            <Icon size={17} />
          </span>
          <span className="flex-one">
            <b>{name}</b>
            <small>{description}</small>
          </span>
          {value === id && <Check size={15} />}
        </button>
      ))}
    </div>
  );
}

export function SearchControl() {
  const { modelId, tools, web, searchMode } = useChat(currentOptions);
  const hover = useMatch("(hover:hover) and (pointer:fine)");
  const [open, change] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const transient = useRef(false);
  const model = getModel(modelId);
  const supportsAuto = model.features.includes("工具");
  const mode = searchMode === "auto" && supportsAuto ? "auto" : "always";
  const SearchIcon = web ? Globe : GlobeOff;
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (model.image || tools.includes("draw")) return null;
  function show(next: boolean, peek = false) {
    window.clearTimeout(timer.current);
    transient.current = peek;
    change(next);
  }
  function choose(next: "off" | "auto" | "always") {
    show(false);
    if (!requireAccount()) return;
    setOptions({ web: next !== "off", searchMode: next === "off" ? mode : next });
    ui.focus();
  }
  const enter = () => {
    window.clearTimeout(timer.current);
    if (hover && !open) timer.current = window.setTimeout(() => show(true, true), 320);
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    if (transient.current) timer.current = window.setTimeout(() => show(false), 180);
  };
  return (
    <Popover
      side="top"
      className="mode-popup search-pop"
      offset={7}
      open={open}
      onOpenChange={show}
      preserveFocus={transient.current}
      trigger={
        <button
          className="plain-btn mode-button web-toggle"
          aria-label="联网搜索"
          aria-pressed={web}
          onPointerEnter={enter}
          onPointerLeave={leave}
          onClick={(e) => {
            if (hover && e.detail) {
              e.preventDefault();
              choose(web ? "off" : (searchMode ?? (supportsAuto ? "auto" : "always")));
            }
          }}
        >
          <SearchIcon size={17} />
          {web && <span>{mode === "auto" ? "自动搜索" : "联网搜索"}</span>}
        </button>
      }
    >
      <div onPointerEnter={enter} onPointerLeave={leave}>
        <div className="menu-label">联网搜索</div>
        <ChoiceList
          items={searchChoices.filter((c) => c.id !== "auto" || supportsAuto)}
          value={web ? mode : "off"}
          choose={choose}
        />
        <button
          className="mode-more"
          onClick={() => {
            show(false);
            openSettings("web");
          }}
        >
          <Settings size={14} />
          搜索设置
        </button>
      </div>
    </Popover>
  );
}
export function ThinkingControl() {
  const { modelId, thinking, tools } = useChat(currentOptions);
  const [open, change] = useState(false);
  const model = getModel(modelId);
  if (model.image || tools.includes("draw") || !model.features.includes("推理")) return null;
  const selected = thinkingChoices.find((c) => c.id === thinking)!;
  return (
    <Popover
      open={open}
      onOpenChange={change}
      side="top"
      offset={7}
      className="mode-popup reasoning-pop"
      hint={"思考模式 · " + selected.name}
      trigger={
        <button
          className="plain-btn mode-button reasoning-toggle"
          aria-label={"思考模式，" + selected.name}
          aria-pressed={thinking !== "auto"}
        >
          <Atom size={18} />
          {thinking !== "auto" && <span>{thinking === "deep" ? "深度思考" : "快速回答"}</span>}
        </button>
      }
    >
      <div className="menu-label">思考模式</div>
      <ChoiceList
        items={thinkingChoices}
        value={thinking}
        choose={(v) => {
          change(false);
          setOptions({ thinking: v });
          ui.focus();
        }}
      />
    </Popover>
  );
}
