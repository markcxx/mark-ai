import { Check, ChevronDown, Moon, Search, Sun, SunMoon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Popover } from "@/components/ui/Controls";
import swatches from "@/data/theme-preview.json";
import "@/styles/theme-selector.css";

export interface ThemeItem {
  id: string;
  name: string;
  dark?: boolean;
  colors?: readonly string[];
}
type Category = "code" | "diagram" | "chart";
const filters = [
  { id: "all", name: "全部", icon: SunMoon },
  { id: "light", name: "浅色", icon: Sun },
  { id: "dark", name: "深色", icon: Moon },
] as const;

function Sample({ theme, kind }: { theme: ThemeItem; kind: Category }) {
  if (kind === "chart" && theme.colors)
    return (
      <span className="scheme-row" aria-hidden>
        {theme.colors.slice(0, 5).map((c, i) => (
          <i key={i} style={{ background: c }} />
        ))}
      </span>
    );
  const colors =
    kind === "chart" ? undefined : (swatches[kind] as Record<string, string[]>)[theme.id];
  if (!colors)
    return (
      <span className="sample-auto">
        <SunMoon size={15} />
      </span>
    );
  const [bg, first, second, third, text] = colors;
  return (
    <svg aria-hidden className="theme-sample" viewBox="0 0 42 24" style={{ background: bg }}>
      {kind === "code" ? (
        <g fill="none" strokeWidth="2.3" strokeLinecap="round">
          <path d="M6 6h8" stroke={first} />
          <path d="M19 6h9M10 12h7" stroke={second} />
          <path d="M22 12h13" stroke={third} />
          <path d="M10 18h14" stroke={text} />
        </g>
      ) : (
        <>
          <path d="M13 12H19V6H27M19 12V18H27" stroke={first} strokeWidth="1.3" fill="none" />
          <rect x="4" y="8.5" width="10" height="7" rx="2" fill={second} />
          <rect x="26" y="3" width="11" height="6" rx="2" fill={first} />
          <rect
            x="26"
            y="15"
            width="11"
            height="6"
            rx="2"
            stroke={first}
            strokeWidth="1.4"
            fill="none"
          />
        </>
      )}
    </svg>
  );
}

export function ThemeSelect({
  title,
  kind,
  items,
  value,
  change,
  preview,
}: {
  title: string;
  kind: Category;
  items: ThemeItem[];
  value: string;
  change: (id: string) => void;
  preview: (id?: string) => void;
}) {
  const listId = useId();
  const searchBox = useRef<HTMLInputElement>(null);
  const [open, toggle] = useState(false);
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all");
  const [query, search] = useState("");
  const [focus, point] = useState(value);
  const selected = items.find((t) => t.id === value) ?? items[0];
  const matches = query.trim().toLowerCase().split(/\s+/);
  const candidates = items.filter((t) => {
    if (filter !== "all" && (t.dark === undefined || t.dark !== (filter === "dark"))) return false;
    const searchText = (
      t.name +
      " " +
      t.id +
      " " +
      (t.dark === undefined ? "" : t.dark ? "深色 dark" : "浅色 light")
    ).toLowerCase();
    return matches.every((word) => searchText.includes(word));
  });
  const current = candidates.findIndex((t) => t.id === focus);
  function select(id: string) {
    change(id);
    preview();
    toggle(false);
  }
  function visit(id: string) {
    point(id);
    preview(id);
  }
  function reset() {
    point("");
    preview();
  }
  useEffect(() => {
    if (!open || !focus) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(listId + focus)?.scrollIntoView({ block: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open, focus, listId]);
  return (
    <Popover
      className="theme-chooser"
      align="end"
      open={open}
      onOpenChange={(next) => {
        toggle(next);
        point(value);
        search("");
        setFilter("all");
        preview();
      }}
      trigger={
        <button aria-label={title} className="picker row theme-trigger" data-setting={title}>
          <Sample theme={selected} kind={kind} />
          <span className="truncate">{selected.name}</span>
          <ChevronDown size={14} />
        </button>
      }
    >
      <label className="row">
        <Search size={15} />
        <input
          ref={searchBox}
          aria-label={"筛选" + title}
          placeholder={"搜索" + title}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={current >= 0 ? listId + focus : undefined}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            reset();
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !candidates.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              select(candidates[Math.max(current, 0)].id);
            }
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const next = e.key === "ArrowUp" ? Math.max(0, current) - 1 : current + 1;
              visit(candidates[(next + candidates.length) % candidates.length].id);
            }
          }}
        />
      </label>
      {kind !== "chart" && (
        <div className="theme-filters" role="group" aria-label="主题明暗">
          {filters.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                reset();
                searchBox.current?.focus({ preventScroll: true });
              }}
            >
              <Icon size={13} />
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="theme-list" role="listbox" id={listId} aria-label={title}>
        {candidates.map((item) => (
          <button
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={value === item.id}
            id={listId + item.id}
            className="menu-item"
            data-active={item.id === focus}
            key={item.id}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse" && focus !== item.id) visit(item.id);
            }}
            onClick={() => select(item.id)}
          >
            <Sample kind={kind} theme={item} />
            <span className="flex-one">{item.name}</span>
            {value === item.id && <Check size={15} />}
          </button>
        ))}
        {!candidates.length && <div className="empty">没有匹配主题</div>}
      </div>
      <div className="caption" aria-live="polite">
        共 {candidates.length} 项<span> · ↑ ↓ 预览，回车应用</span>
      </div>
    </Popover>
  );
}
