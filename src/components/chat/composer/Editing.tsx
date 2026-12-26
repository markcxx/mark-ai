import { useState, type RefObject } from "react";
import {
  Bold,
  Code,
  Heading2,
  History,
  Italic,
  List,
  ListOrdered,
  Quote,
  Search,
  Strikethrough,
  X,
} from "lucide-react";
import { IconButton, Popover } from "@/components/ui/Controls";
import { currentDraft, setDraft, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { timeLabel } from "@/lib/actions";

const styles = [
  ["标题", Heading2, "## ", ""],
  ["粗体", Bold, "**", "**"],
  ["斜体", Italic, "*", "*"],
  ["删除线", Strikethrough, "~~", "~~"],
  ["代码", Code, "`", "`"],
  ["项目列表", List, "- ", ""],
  ["编号列表", ListOrdered, "1. ", ""],
  ["引用段落", Quote, "> ", ""],
] as const;

export function applyFormat(textarea: HTMLTextAreaElement | null, index: number) {
  if (!textarea) return;
  const [name, , start, end] = styles[index];
  const { value, selectionStart: from, selectionEnd: to } = textarea;
  const selection = value.slice(from, to) || name;
  const before = value.slice(0, from);
  const after = value.slice(to);
  const leading = !end && before && !before.endsWith("\n") ? "\n" : "";
  const plain = selection.startsWith(start) && (!end || selection.endsWith(end));
  const unwrapped = plain
    ? selection.slice(start.length, selection.length - end.length)
    : selection;
  const wrapped = plain ? unwrapped : leading + start + selection + end;
  const text = before + wrapped + after;
  setDraft({ text, example: undefined });
  requestAnimationFrame(() => {
    textarea.focus({ preventScroll: true });
    const offset = from + (plain ? 0 : leading.length + start.length);
    if (from === to) textarea.setSelectionRange(offset, offset + unwrapped.length);
    else textarea.setSelectionRange(from, from + wrapped.length);
  });
}

export function FormattingBar({
  editor,
  dismiss,
}: {
  editor: RefObject<HTMLTextAreaElement | null>;
  dismiss: () => void;
}) {
  return (
    <div className="format-bar" role="group" aria-label="文本格式">
      {styles.map(([label, icon], i) => (
        <IconButton
          key={label}
          label={label}
          size={16}
          icon={icon}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => applyFormat(editor.current, i)}
        />
      ))}
      <span className="flex-one" />
      <IconButton label="收起格式栏" size={15} icon={X} onClick={dismiss} />
    </div>
  );
}

export function InputHistory() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const threads = useChat((s) => s.threads);
  const entries = threads
    .flatMap((t) => t.turns)
    .filter((t) => t.prompt.toLocaleLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.time - a.time);
  return (
    <Popover
      className="history-pop"
      side="top"
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        setQuery("");
      }}
      trigger={<IconButton label="输入历史" className="input-history" icon={History} />}
    >
      <label className="popover-search">
        <Search size={15} />
        <input
          autoFocus
          className="flex-one"
          placeholder="搜索最近输入"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="prompt-list">
        {entries.map((turn) => (
          <button
            key={turn.id}
            className="menu-item"
            onClick={() => {
              const { text } = currentDraft(useChat.getState());
              setDraft({
                text: [text, turn.prompt].filter(Boolean).join("\n"),
                example: undefined,
              });
              setOpen(false);
              ui.focus();
            }}
          >
            <span className="truncate flex-one">{turn.prompt}</span>
            <span className="caption">{timeLabel(turn.time)}</span>
          </button>
        ))}
        {!entries.length && <div className="empty">没有匹配的输入</div>}
      </div>
    </Popover>
  );
}
