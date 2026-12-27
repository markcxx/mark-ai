import { commandAt, replaceCommand } from "@/lib/commands";
import { useLayoutEffect, useRef } from "react";
import { BookOpenText, CornerDownLeft, FileText, type LucideIcon } from "lucide-react";
import { accessibleModel } from "@/stores/registry";
import { useAssistants } from "@/stores/assistants";
import { Portrait } from "@/components/agents/Portrait";
import { useSettings } from "@/stores/settings";
import { useSkills } from "@/stores/skills";
import { requireAccount } from "@/stores/runtime";
import { tools, getModel } from "@/data/catalog";
import {
  addAttachment,
  currentOptions,
  setOptions,
  libraryFiles,
  setDraft,
  useChat,
} from "@/stores/chat";

interface Choice {
  id: string;
  name: string;
  detail: string;
  command?: string;
  portrait?: string;
  icon: LucideIcon;
  select: () => number | undefined;
}
export function suggestionsFor(text: string, caret: number): Choice[] | null {
  const range = commandAt(text, caret);
  if (!range) return null;
  const { search, trigger } = range;
  const options = currentOptions(useChat.getState());
  const installed = useSettings.getState().installed;
  const image = !!getModel(options.modelId).image;
  const replace = (insertion = "") => {
    const result = replaceCommand(text, range, insertion);
    setDraft({ text: result.text, example: undefined });
    return result.caret;
  };
  function apply(fn: () => void) {
    if (!requireAccount()) return;
    fn();
    return replace();
  }
  const skills: Choice[] = image
    ? []
    : [
        ...useSkills
          .getState()
          .items.filter((k) => (k.name + k.command + k.description).toLowerCase().includes(search))
          .map((k) => ({
            id: "personal:" + k.id,
            name: k.name,
            icon: BookOpenText,
            command: k.command,
            detail: k.description || "个人技能",
            select: () =>
              apply(() =>
                setOptions({ personal: [...new Set([...(options.personal || []), k.id])] }),
              ),
          })),
        ...tools
          .filter(
            (t) =>
              installed.includes(t.id) &&
              (t.id + t.name + t.description).toLowerCase().includes(search),
          )
          .map((t) => ({
            id: "skill:" + t.id,
            name: t.name,
            icon: t.icon,
            command: t.id,
            detail: t.description,
            select: () =>
              apply(() =>
                setOptions(
                  t.id === "web"
                    ? { web: true, searchMode: options.searchMode ?? "auto" }
                    : { tools: [...new Set([...options.tools, t.id])] },
                ),
              ),
          })),
      ];
  if (trigger === "/") return skills;
  const agents = useAssistants.getState().items.flatMap((agent) => {
    const detail = agent.model ? getModel(accessibleModel(agent.model)).name : "自动选择模型";
    if (!(agent.id + agent.name + detail + (agent.job ?? "")).toLowerCase().includes(search))
      return [];
    return [
      {
        id: "agent:" + agent.id,
        name: agent.name,
        portrait: agent.icon,
        icon: FileText,
        detail,
        select: () => replace("@" + agent.name),
      },
    ];
  });
  const files = libraryFiles(useChat.getState())
    .filter((f) => f.name.toLowerCase().includes(search))
    .map((file) => ({
      id: file.id,
      name: file.name,
      icon: FileText,
      detail: file.size,
      select: () => apply(() => addAttachment(file)),
    }));
  return [...agents, ...files.slice(0, 8), ...skills, ...files.slice(8)];
}

export function Suggestions({
  items,
  index,
  files,
  choose,
  onHighlight,
}: {
  items: Choice[];
  index: number;
  files: boolean;
  choose: (i: number) => void;
  onHighlight: (i: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The welcome editor floats near the top. The active chat editor sits at the bottom.
  useLayoutEffect(() => {
    const list = ref.current!;
    const composer = list.parentElement!;
    const scrollArea = composer.closest(".welcome");
    const place = () => {
      const rect = composer.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const above =
        rect.top - Math.max(scrollArea?.getBoundingClientRect().top ?? 0, viewportTop) - 16;
      const below =
        Math.min(scrollArea?.getBoundingClientRect().bottom ?? Infinity, viewportBottom) -
        rect.bottom -
        16;
      list.dataset.placement = below > above ? "below" : "above";
      list.style.setProperty("--suggestion-space", Math.max(86, above, below) + "px");
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(composer);
    scrollArea?.addEventListener("scroll", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      scrollArea?.removeEventListener("scroll", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, []);
  useLayoutEffect(() => {
    const list = ref.current!;
    const row = list.querySelector<HTMLElement>("[aria-selected=true]");
    if (!row) return;
    const top = row.offsetTop - (list.firstElementChild?.clientHeight ?? 0) - 5;
    const bottom = row.offsetTop + row.offsetHeight + 5;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight;
  }, [index, items.length]);
  return (
    <div
      ref={ref}
      className="suggestions floating"
      id="suggestions"
      role="listbox"
      aria-label={files ? "选择助理、文件或技能" : "加载技能"}
    >
      <div className="menu-label">
        {files ? "助理、文件和技能" : "加载技能"}
        <span>↑ ↓ 选择 · ↵ 确认 · Esc 关闭</span>
      </div>
      {items.length ? (
        items.map(({ id, name, portrait, icon: Icon, detail, command }, i) => (
          <button
            role="option"
            id={"choice-" + i}
            key={id}
            aria-selected={i === index}
            className="menu-item"
            tabIndex={-1}
            onMouseMove={() => onHighlight(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(i)}
          >
            {portrait ? <Portrait icon={portrait} size={21} /> : <Icon size={16} />}
            <span className="truncate">{name}</span>
            <span className="flex-one truncate caption">{detail}</span>
            {command && <span className="suggestion-command truncate">/{command}</span>}
            <CornerDownLeft className="suggestion-return" size={13} />
          </button>
        ))
      ) : (
        <div className="empty">没有找到匹配的{files ? "助理、文件或技能" : "指令"}</div>
      )}
    </div>
  );
}
