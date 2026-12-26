import { useState } from "react";
import { ArrowUpLeft, ChevronDown, CornerDownRight, Quote, X } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { getModel } from "@/data/catalog";
import { timeLabel } from "@/lib/actions";
import type { Excerpt } from "@/lib/types";
import { activeThread, currentDraft, setDraft, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import "@/styles/excerpts.css";

export function addExcerpt(quote: Excerpt, text?: string) {
  const draft = currentDraft(useChat.getState());
  const quotes = draft.quotes ?? [];
  const existing = quotes.find(
    (q) => q.text === quote.text && q.turnId === quote.turnId && quote.replyId === q.replyId,
  );
  setDraft({
    quotes: existing ? quotes : [...quotes, quote],
    ...(text ? { text: [draft.text, text].filter(Boolean).join("\n"), example: undefined } : {}),
  });
  ui.focus();
}

function locate(quote: Excerpt) {
  const thread = activeThread(useChat.getState());
  const source = thread?.turns.find((t) => t.id === quote.turnId);
  if (!source) {
    toast("原消息已移除，仍可查看引用内容");
    return;
  }
  if (quote.replyId && source.replies[source.current].id !== quote.replyId) {
    const i = source.replies.findIndex((r) => r.id === quote.replyId);
    toast(i < 0 ? "引用来自修改前的回复" : "引用来自第 " + (i + 1) + " 版回复");
  }
  ui.jump(quote.turnId);
}
export function SourceLabel({ quote }: { quote: Excerpt }) {
  return (
    <span className="excerpt-source row">
      {quote.modelId ? <ModelIcon id={quote.modelId} size={15} /> : <Quote size={14} />}
      <span className="truncate">{quote.modelId ? getModel(quote.modelId).name : "我的提问"}</span>
      <time>{timeLabel(quote.time)}</time>
    </span>
  );
}

function ExcerptRow({ quote, remove }: { quote: Excerpt; remove?: () => void }) {
  const [open, toggle] = useState(false);
  return (
    <div className={"excerpt-row " + (remove ? "draft-note" : "sent-excerpt")} data-open={open}>
      <div className="excerpt-top row">
        <button className="excerpt-preview" aria-expanded={open} onClick={() => toggle(!open)}>
          <SourceLabel quote={quote} />
          <ChevronDown size={13} className="disclose" />
          <span className="excerpt-words">{quote.text}</span>
        </button>
        <IconButton label="定位原消息" icon={ArrowUpLeft} size={15} onClick={() => locate(quote)} />
        {remove && <IconButton label="取消引用" icon={X} size={15} onClick={remove} />}
      </div>
    </div>
  );
}

export function Excerpts({ quotes, draft = false }: { quotes?: Excerpt[]; draft?: boolean }) {
  if (!quotes?.length) return null;
  return (
    <div className={"excerpt-list" + (draft ? " in-draft" : " in-bubble")} aria-label="引用的内容">
      {quotes.length > 1 && (
        <div className="excerpt-count row">
          <CornerDownRight size={13} />
          {quotes.length} 段引用
        </div>
      )}
      {quotes.map((q, index) => (
        <ExcerptRow
          quote={q}
          key={q.turnId + q.time + index}
          remove={
            draft
              ? () => {
                  setDraft({ quotes: quotes.filter((t) => t !== q) });
                  ui.focus();
                }
              : undefined
          }
        />
      ))}
    </div>
  );
}
