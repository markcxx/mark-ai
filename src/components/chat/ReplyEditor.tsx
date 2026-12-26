import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { replyText } from "@/lib/progress";
import { plainText } from "@/lib/answerText";
import { activeReply, saveRevision, useChat } from "@/stores/chat";
import { Segments } from "@/components/ui/Controls";
import type { Block, Turn } from "@/lib/types";
import { RichText } from "./RichText";

export function FoldedMessage({
  turn,
  user = false,
  open,
}: {
  turn: Turn;
  user?: boolean;
  open: () => void;
}) {
  const text = user ? turn.prompt : replyText(activeReply(turn));
  const label = user ? "展开问题" : "展开回复";
  return (
    <button aria-expanded={false} aria-label={label} className="row folded-message" onClick={open}>
      <span className="truncate">{plainText(text.slice(0, 200)) || label}</span>
      <ChevronDown size={14} />
    </button>
  );
}
export function ReplyEditor({ turn, close }: { turn: Turn; close: () => void }) {
  const reply = activeReply(turn);
  const [blocks, set] = useState(reply.blocks);
  const [mode, view] = useState<"edit" | "preview">("edit");
  const pending = useChat((s) => !!s.run);
  const first = blocks.findIndex((b) => b.kind === "markdown");
  const dirty = blocks.some(
    (b, i) => b.kind === "markdown" && b.text !== (reply.blocks[i] as { text: string }).text,
  );
  const valid = dirty && !pending && blocks.some((b) => b.kind === "markdown" && b.text.trim());
  function save() {
    if (valid && saveRevision(turn.id, reply.id, blocks)) close();
  }
  const other: Record<Exclude<Block["kind"], "markdown">, string> = {
    file: "文件",
    chart: "图表",
    calculation: "计算结果",
    photos: "图片",
  };
  return (
    <form
      className="edit-reply"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          save();
        }
      }}
    >
      <div className="row spread">
        <Segments
          label="回复编辑方式"
          items={[
            ["edit", "编辑"],
            ["preview", "预览"],
          ]}
          value={mode}
          onChange={view}
        />
        <span className="caption">保留原回复</span>
      </div>
      {blocks.map((block, i) =>
        block.kind === "markdown" ? (
          mode === "edit" ? (
            <textarea
              autoFocus={i === first}
              aria-label={i === first ? "编辑回复内容" : "编辑回复片段 " + (i + 1)}
              rows={Math.max(3, Math.min(14, block.text.split("\n").length + 1))}
              key={i}
              value={block.text}
              onChange={(e) =>
                set(
                  blocks.map((b, index) =>
                    i === index ? { kind: "markdown", text: e.target.value } : b,
                  ),
                )
              }
            />
          ) : (
            <RichText key={i} text={block.text} reply={reply} />
          )
        ) : (
          <p key={i} className="caption">
            {other[block.kind]}将原样保留
          </p>
        ),
      )}
      <div className="row">
        <span className="flex-one" />
        <button type="button" className="btn sm" onClick={close}>
          取消
        </button>
        <button className="btn sm primary" disabled={!valid}>
          保存为新版本
        </button>
      </div>
    </form>
  );
}
