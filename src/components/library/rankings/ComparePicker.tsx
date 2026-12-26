import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, Plus, Search, X } from "lucide-react";
import { ProviderMark } from "@/components/ui/Identity";
import { Hint, IconButton, Popover } from "@/components/ui/Controls";
import { evaluationBrand } from "../../../../shared/evaluation-brands";
import { family, effortLabel } from "../../../../shared/evaluation-family";
import type { EvaluationName } from "../../../../shared/evaluations";
import "./compare-picker.css";

export function RankIcon({
  vendor,
  name,
  size = 18,
}: {
  vendor: string;
  name?: string;
  size?: number;
}) {
  const { logo, color, raster } = evaluationBrand(vendor, name);
  return (
    <span className="rank-logo" data-brand={logo} aria-hidden>
      {raster ? (
        <img src={"/images/model-icons/" + logo + "." + raster} width={size} height={size} alt="" />
      ) : logo === "custom" ? (
        <span className="rank-initial">{vendor[0]}</span>
      ) : (
        <ProviderMark logo={logo} color={color} size={size} />
      )}
    </span>
  );
}

function EffortIcon({ name }: { name: string }) {
  const key = name.toLowerCase();
  const level = ["minimal", "low", "medium", "high", "xhigh", "max"].indexOf(key);
  if (level < 0)
    return (
      <span className="effort-type" aria-hidden>
        {key.includes("non-") ? "–" : "✧"}
      </span>
    );
  return (
    <span className="effort-signal" aria-hidden>
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <i key={n} data-active={n <= level} style={{ height: 5 + n * 2 }} />
      ))}
    </span>
  );
}
type Group = { key: string; title: string; vendor: string; options: EvaluationName[] };
function groupOptions(models: EvaluationName[], except: string[], query: string) {
  const groups = new Map<string, Group>();
  const terms = query.toLowerCase().trim().split(/\s+/);
  for (const model of models) {
    if (except.includes(model.id)) continue;
    const { name, vendor } = model;
    if (query) {
      const haystack = [name, vendor, evaluationBrand(vendor, name).aliases]
        .join(" ")
        .toLowerCase();
      if (!terms.every((term) => haystack.includes(term))) continue;
    }
    const title = family(name);
    const key = JSON.stringify([vendor, title]);
    if (!groups.has(key)) groups.set(key, { key, title, vendor, options: [] });
    groups.get(key)!.options.push(model);
  }
  return [...groups.values()];
}

type Props = {
  ids: string[];
  index: number;
  models: EvaluationName[];
  change: (ids: string[]) => void;
};
export function ComparePicker({ models, ids, index, change }: Props) {
  const [open, toggle] = useState(false);
  const [query, search] = useState("");
  const [detail, expand] = useState<Group>();
  const [position, point] = useState<number>();
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const active = models.find((m) => m.id === ids[index]);
  const pointer = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const panel = useId();
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const groups = useMemo(
    () =>
      open
        ? groupOptions(
            models,
            ids.filter((_, i) => i !== index),
            query,
          )
        : [],
    [models, ids, index, query, open],
  );
  const options = detail?.options || groups;
  const cursor =
    position ??
    Math.max(
      0,
      groups.findIndex((g) => g.options.some((m) => m.id === active?.id)),
    );
  const label = active ? "对比模型 " + (index + 1) : "添加模型";
  function openMenu(value: boolean) {
    pointer.current = false;
    toggle(value);
    search("");
    expand(undefined);
    point(undefined);
  }
  function choose(item: Group | EvaluationName) {
    pointer.current = false;
    if ("options" in item && item.options.length > 1) {
      expand(item);
      point(
        Math.max(
          0,
          item.options.findIndex((m) => m.id === active?.id),
        ),
      );
      if (!touch) input.current?.focus({ preventScroll: true });
      return;
    }
    const next = ids.slice();
    next[index] = "options" in item ? item.options[0].id : item.id;
    change(next);
    openMenu(false);
  }
  function back() {
    pointer.current = false;
    point(
      Math.max(
        0,
        groups.findIndex((g) => g.key === detail?.key),
      ),
    );
    expand(undefined);
    if (!touch) input.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open || !list || pointer.current || !options.length) return;
    // The portal mounts before Radix measures the available height. Reveal the
    // current choice after layout, also when the on-screen keyboard resizes it.
    const observer = new ResizeObserver(() => {
      if (!pointer.current) list.children[cursor]?.scrollIntoView({ block: "nearest" });
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [cursor, detail, list, open, options.length, query]);
  const title = active ? family(active.name) : "添加模型";
  const effort = active && effortLabel(active.name);
  const fullName = active?.name.replace(", Default Fallback", "");
  return (
    <div className={"radar-choice radar-series-" + index + (active ? "" : " add-model")}>
      <Popover
        align={index % 2 ? "end" : "start"}
        open={open}
        onOpenChange={openMenu}
        className="radar-menu"
        preserveFocus={touch}
        trigger={
          <button className="radar-trigger" aria-label={label} aria-description={fullName}>
            {active ? (
              <>
                {/* Focus returns to the button on close. Only hovering the label should show a tip. */}
                <Hint label={fullName}>
                  <span className="radar-model">
                    <RankIcon {...active} size={17} />
                    <span className="truncate">{title}</span>
                    {effort && <small>{effort}</small>}
                  </span>
                </Hint>
                <ChevronDown className="radar-caret" size={13} />
              </>
            ) : (
              <>
                <Plus size={15} />
                {title}
              </>
            )}
          </button>
        }
      >
        <div className="radar-search row">
          {detail ? (
            <IconButton label="返回型号" icon={ArrowLeft} onClick={back} size={16} />
          ) : (
            <Search size={16} />
          )}
          <input
            type="text"
            role="combobox"
            aria-autocomplete="list"
            ref={input}
            aria-label={"搜索" + label}
            placeholder="搜索模型、厂商或推理档位"
            autoComplete="off"
            aria-expanded={open}
            aria-controls={panel}
            aria-activedescendant={options[cursor] ? panel + "-" + cursor : undefined}
            value={query}
            onChange={(e) => {
              pointer.current = false;
              search(e.target.value);
              point(e.target.value ? 0 : undefined);
              expand(undefined);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              pointer.current = false;
              if (detail && (e.key === "ArrowLeft" || e.key === "Backspace") && !query) {
                e.preventDefault();
                back();
                return;
              }
              const n = options.length;
              if (!n) return;
              if (
                e.key === "Enter" ||
                (e.key === "ArrowRight" && !query && !detail && groups[cursor]?.options.length > 1)
              ) {
                e.preventDefault();
                choose(options[cursor]);
                return;
              }
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              point((cursor + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
            }}
          />
          {query && (
            <IconButton
              label="清空模型搜索"
              size={14}
              icon={X}
              onClick={() => {
                search("");
                point(undefined);
                expand(undefined);
                input.current?.focus();
              }}
            />
          )}
        </div>
        {detail ? (
          <div className="radar-family row">
            <RankIcon vendor={detail.vendor} name={detail.title} />
            <strong className="truncate">{detail.title}</strong>
            <span>推理档位</span>
          </div>
        ) : (
          <div className="radar-group-label">
            {query ? "匹配结果" : "可对比型号"}
            <span>{groups.length}</span>
          </div>
        )}
        <div
          id={panel}
          ref={setList}
          className="radar-list"
          role="listbox"
          aria-label={detail ? "选择推理档位" : "选择评测型号"}
        >
          {options.map((item, i) => {
            const group = "options" in item;
            const selected = group
              ? item.options.some((m) => active?.id === m.id)
              : active?.id === item.id;
            const name = group ? item.title : effortLabel(item.name) || "默认";
            return (
              <button
                type="button"
                id={panel + "-" + i}
                role="option"
                tabIndex={-1}
                aria-selected={selected}
                className="radar-option"
                key={group ? item.key : item.id}
                data-cursor={cursor === i}
                onClick={() => choose(item)}
                onPointerMove={(e) => {
                  if (e.pointerType === "mouse" && cursor !== i) {
                    pointer.current = true;
                    point(i);
                  }
                }}
              >
                {group ? (
                  <RankIcon vendor={item.vendor} name={item.title} />
                ) : (
                  <EffortIcon name={name} />
                )}
                <span className="radar-name">{name}</span>
                {group && item.options.length > 1 ? (
                  <span className="radar-levels">
                    {selected ? effort || "默认" : item.options.length + " 档"}
                    <ChevronRight size={14} />
                  </span>
                ) : (
                  <>
                    {group && <small>{effortLabel(item.options[0].name)}</small>}
                    {selected && <Check size={15} />}
                  </>
                )}
              </button>
            );
          })}
          {!options.length && <div className="empty">没有匹配的型号，试试其他关键词</div>}
        </div>
      </Popover>
      {active && ids.length > 2 && (
        <IconButton
          icon={X}
          label={"移除 " + title}
          size={13}
          onClick={() => change(ids.filter((_, i) => i !== index))}
        />
      )}
    </div>
  );
}
