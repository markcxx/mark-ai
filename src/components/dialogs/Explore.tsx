import { matchesModel } from "@/lib/model-search";
import { useSettings } from "@/stores/settings";
import { useAvailableModels } from "@/stores/providers";
import { ModelIcon } from "@/components/ui/Identity";
import { useSkills } from "@/stores/skills";
import { searchDirectory } from "@/components/studio/search";
import { groupsFor } from "@/components/studio/catalog";
import { goTo, openSettings } from "@/stores/studio";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  Check,
  CirclePlay,
  CornerDownLeft,
  Folder,
  MessageSquare,
  PenLine,
  Search,
  Settings2,
  SquarePen,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { examples, tools } from "@/data/catalog";
import { dateLabel } from "@/lib/actions";
import { ModalFrame, IconButton } from "@/components/ui/Controls";
import {
  activeReply,
  currentOptions,
  setOptions,
  toggleTool,
  fillExample,
  newThread,
  openThread,
  tryExample,
  useChat,
} from "@/stores/chat";
import { ui } from "@/stores/ui";
import { replyText } from "@/lib/progress";
import type { Scenario } from "@/lib/types";

const close = () => ui.show(null);
export function Examples() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Scenario>("research");
  const [filter, setFilter] = useState("全部");
  const playing = useChat((s) => !!s.run);
  const list = examples.filter(
    (e) =>
      (e.name + e.prompt + e.id).toLowerCase().includes(query.toLowerCase().trim()) &&
      (filter === "全部" || (filter === "技能" && !!e.tools) || (filter === "联网" && !!e.web)),
  );
  const current = list.find((e) => e.id === selected) ?? list[0];
  function fill() {
    ui.navigate("chats");
    fillExample(current.id);
  }
  return (
    <ModalFrame title="快捷提问" wide onClose={close} className="examples-modal" autoFocus={false}>
      <div className="example-filters">
        <div className="filter-line">
          {["全部", "技能", "联网"].map((name) => (
            <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
              {name}
            </button>
          ))}
        </div>
        <label className="field row">
          <Search size={15} />
          <input
            placeholder="搜索提问"
            className="flex-one"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="modal-body example-list">
        {list.map(({ id, icon: Icon, name, prompt }) => (
          <button
            key={id}
            aria-pressed={id === current?.id}
            onClick={() => setSelected(id)}
            onDoubleClick={() => tryExample(id)}
          >
            <Icon size={18} />
            <span className="flex-one truncate">{name}</span>
            {id === current?.id && <Check size={15} />}
            <span className="sr-only">{prompt}</span>
          </button>
        ))}
        {!list.length && <div className="empty">没有匹配的提问</div>}
      </div>
      {current && (
        <div className="example-preview">
          <p>{current.prompt}</p>
          <span className="caption">
            {playing
              ? "打开新对话会暂停正在生成的回复。"
              : "将自动加载相应技能，填入后可以继续编辑再发送。"}
          </span>
        </div>
      )}
      <div className="modal-footer">
        <button className="btn" disabled={!current} onClick={fill}>
          <PenLine />
          填入当前对话
        </button>
        <button className="btn primary" disabled={!current} onClick={() => tryExample(current.id)}>
          <CirclePlay />
          填入新对话
        </button>
      </div>
    </ModalFrame>
  );
}

type Result = {
  id: string;
  title: string;
  icon: LucideIcon;
  meta?: string;
  model?: string;
  subtitle?: string;
  go: () => void;
};
const commands: Result[] = [
  { id: "new", icon: SquarePen, title: "新对话", go: newThread },
  { id: "samples", icon: CirclePlay, title: "快捷提问", go: () => ui.show({ type: "examples" }) },
  { id: "files", icon: Folder, title: "文件库", go: () => ui.navigate("files") },
  { id: "tools", icon: Wrench, title: "技能中心", go: () => ui.navigate("tools") },
  { id: "models", icon: Boxes, title: "模型库", go: () => ui.navigate("models") },
  { id: "settings", icon: Settings2, title: "设置", go: () => openSettings() },
];

export function SearchPalette() {
  const agent = useChat((s) => s.assistant);
  const [scoped, scope] = useState(agent !== "mark");
  const labels = useChat((s) => s.labels);
  const threads = useChat((s) => s.threads);
  const [value, setValue] = useState("");
  const [cursor, setCursor] = useState(0);
  const query = value.trim().toLowerCase();
  const box = useRef<HTMLDivElement>(null);
  const matches: Result[] = threads
    .filter((t) => !scoped || t.assistant === agent)
    .toSorted((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((t) => {
      const hit = query
        ? t.turns.find((turn) =>
            (turn.prompt + replyText(activeReply(turn))).toLowerCase().includes(query),
          )
        : undefined;
      const tag =
        query &&
        labels.find(
          (l) => l.threads.includes(t.id) && ("#" + l.name.toLowerCase()).includes(query),
        );
      if (!hit && !tag && !t.title.toLowerCase().includes(query)) return [];
      const text = hit ? hit.prompt + " " + replyText(activeReply(hit)) : tag ? "#" + tag.name : "";
      const start = Math.max(0, text.toLowerCase().indexOf(query) - 24);
      return [
        {
          id: t.id,
          title: t.title,
          icon: MessageSquare,
          meta: dateLabel(t.updatedAt),
          subtitle: text.slice(start, start + 84),
          go: () => openThread(t.id, hit?.id),
        },
      ];
    });
  const enhanced = useSettings((s) => s.commandPaletteV2);
  const available = useAvailableModels();
  const custom = useSkills((s) => s.items);
  const installed = useSettings((s) => s.installed);
  const options = useChat(currentOptions);
  const launch = (run: () => void) => {
    ui.navigate("chats");
    run();
    ui.focus();
  };
  const settingHits: Result[] =
    !enhanced || !query
      ? []
      : searchDirectory(groupsFor("settings"), query)
          .slice(0, 6)
          .map((h) => ({
            id: "settings-" + h.route.page + "-" + h.name,
            title: h.name,
            meta: h.section,
            icon: h.icon,
            go: () => goTo(h.route),
          }));
  const models: Result[] =
    !enhanced || !query
      ? []
      : available
          .filter((m) => matchesModel(m, query))
          .slice(0, 10)
          .map((m) => ({
            id: m.id,
            title: m.name,
            icon: Boxes,
            model: m.id,
            meta: m.id === options.modelId && !options.autoModel ? "已选" : "切换",
            subtitle: m.family + (m.image ? " · 绘图" : " · " + m.context + "K"),
            go: () => launch(() => setOptions({ modelId: m.id })),
          }));
  const skillQuery = query.replace(/^\//, "");
  const skills: Result[] =
    !enhanced || !query
      ? []
      : [
          ...tools
            .filter(
              (t) => installed.includes(t.id) && (t.name + t.id).toLowerCase().includes(skillQuery),
            )
            .map((t) => ({
              id: "skill-" + t.id,
              title: t.name,
              icon: t.icon,
              meta: (t.id === "web" ? options.web : options.tools.includes(t.id)) ? "移除" : "加载",
              subtitle: "/" + t.id + " · " + t.description,
              go: () => launch(() => toggleTool(t.id)),
            })),
          ...custom
            .filter((k) => (k.name + k.command).toLowerCase().includes(skillQuery))
            .map((k) => {
              const items = options.personal || [],
                selected = items.includes(k.id);
              return {
                id: "personal-" + k.id,
                title: k.name,
                icon: Wrench,
                meta: selected ? "移除" : "加载",
                subtitle: "/" + k.command + " · " + k.description,
                go: () =>
                  launch(() =>
                    setOptions({
                      personal: selected ? items.filter((id) => id !== k.id) : [...items, k.id],
                    }),
                  ),
              };
            }),
        ];
  const sections: [string, Result[]][] = [
    ["技能", skills],
    ["模型", models],
    ["设置", settingHits],
  ];
  const actions = commands.filter((c) => c.title.includes(query));
  sections.unshift([query ? "匹配的对话" : "最近对话", matches]);
  sections.push(["命令", actions]);
  const results = sections.flatMap(([, items]) => items);
  useEffect(() => {
    box.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [cursor]);
  function group(title: string, items: Result[], offset = 0) {
    return (
      items.length > 0 && (
        <>
          <div className="menu-label">{title}</div>
          {items.map(({ icon: Icon, title, id, meta, go, subtitle, model }, i) => (
            <button
              role="option"
              aria-selected={cursor === i + offset}
              className="result-option"
              key={id}
              onMouseMove={() => setCursor(i + offset)}
              onClick={go}
            >
              {model ? <ModelIcon id={model} size={17} /> : <Icon size={17} />}
              <span className="flex-one">
                <span className="truncate">{title}</span>
                {subtitle && <small className="truncate">{subtitle}</small>}
              </span>
              {cursor === i + offset ? (
                <CornerDownLeft size={15} />
              ) : meta ? (
                <span className="caption">{meta}</span>
              ) : (
                <ArrowUpRight size={15} />
              )}
            </button>
          ))}
        </>
      )
    );
  }
  return (
    <ModalFrame title="搜索对话" hideTitle onClose={close} className="search-modal">
      <div className="palette-field row">
        <Search size={19} />
        <input
          autoFocus
          aria-label="搜索对话和命令"
          placeholder={
            scoped
              ? "搜索此助理的话题和消息…"
              : enhanced
                ? "搜索对话、技能、模型与设置…"
                : "搜索标题、消息和命令…"
          }
          className="flex-one"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !results.length) return;
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              setCursor(
                (cursor + results.length + (e.key === "ArrowUp" ? -1 : 1)) % results.length,
              );
            }
            if (e.key === "Enter") {
              e.preventDefault();
              results[cursor]?.go();
            }
          }}
        />
        {agent !== "mark" && (
          <button
            className="btn sm"
            onClick={() => {
              scope(!scoped);
              setCursor(0);
            }}
          >
            {scoped ? "全部助理" : "当前助理"}
          </button>
        )}
        <IconButton label="关闭搜索" icon={X} onClick={close} />
      </div>
      <div role="listbox" aria-label="搜索结果" className="result-list" ref={box}>
        {sections.map(
          ([title, list], i) =>
            list.length > 0 && (
              <div key={title}>
                {group(
                  title,
                  list,
                  sections.slice(0, i).reduce((n, [, items]) => n + items.length, 0),
                )}
              </div>
            ),
        )}
        {!results.length && <div className="empty">没有找到对话或命令</div>}
      </div>
      <div className="palette-footer row">
        <span className="flex-one">{matches.length} 个对话</span>
        <span>↑ ↓ 选择</span>
        <span>↵ 打开</span>
        <span>Esc 关闭</span>
      </div>
    </ModalFrame>
  );
}
