import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUp,
  Copy,
  CornerDownLeft,
  Maximize2,
  MessageCirclePlus,
  Quote,
  TextQuote,
  X,
} from "lucide-react";
import { copy } from "@/lib/actions";
import { currentDraft, send, setDraft, useChat } from "@/stores/chat";
import { IconButton, KeyHint } from "@/components/ui/Controls";
import { useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import type { Excerpt } from "@/lib/types";
import { SourceLabel, addExcerpt } from "./references/Excerpts";
import { usePassage } from "./references/usePassage";

function InlineAsk({ quote, dismiss }: { quote: Excerpt; dismiss: () => void }) {
  const [text, edit] = useState("");
  const busy = useChat((s) => !!s.run);
  function expand() {
    addExcerpt(quote, text);
    dismiss();
  }
  function submit() {
    if (!text.trim()) return;
    if (busy) {
      expand();
      return;
    }
    const original = currentDraft(useChat.getState());
    send({ quotes: [quote], text, files: [] });
    setDraft(original);
    dismiss();
    ui.focus();
  }
  return (
    <div className="inline-ask">
      <div className="row inline-ask-title">
        <SourceLabel quote={quote} />
        <span className="flex-one" />
        <IconButton icon={Maximize2} label="移至主输入框" onClick={expand} size={14} />
        <IconButton icon={X} label="关闭追问" onClick={dismiss} size={15} />
      </div>
      <p>{quote.text}</p>
      <div className="row ask-editor">
        <textarea
          autoFocus
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder="针对这段内容提问…"
          aria-label="划词追问内容"
          rows={1}
          onKeyDown={(e) => {
            if (!e.nativeEvent.isComposing && !e.shiftKey && e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <IconButton
          label={busy ? "加入主输入框" : "发送追问"}
          icon={busy ? CornerDownLeft : ArrowUp}
          disabled={!text.trim()}
          onClick={submit}
        />
      </div>
      <div className="row inline-prompts">
        {["解释一下", "举个例子", "再精简些"].map((label) => (
          <button onClick={() => edit(label)} key={label}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

// A passage can be discussed in place or collected alongside other references in a draft.
export function SelectionToolbar() {
  const enabled = useSettings((p) => p.selectionBar);
  const inline = useSettings((p) => p.inlineAsk);
  const { passage, surface, dismiss, ask, writing } = usePassage();
  const quote = passage?.quote;
  useEffect(() => {
    if (!enabled || !quote || writing) return;
    const key = (e: KeyboardEvent) => {
      if (
        useSettings.getState().enableShortcuts &&
        !e.isComposing &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "l" &&
        e.shiftKey
      ) {
        e.preventDefault();
        addExcerpt(quote);
        dismiss();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [enabled, quote, writing, dismiss]);
  if (!enabled || !quote) return null;
  return createPortal(
    <div className="passage-anchor" ref={surface} role="group" aria-label="所选文字操作">
      {writing ? (
        <InlineAsk quote={quote} dismiss={dismiss} />
      ) : (
        <div
          className="passage-bar row"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
        >
          {inline && (
            <button className="plain-btn ask-choice" aria-label="就地追问" onClick={ask}>
              <MessageCirclePlus size={16} />
              追问
            </button>
          )}
          <button
            className="plain-btn collect-choice"
            aria-label="引用追问"
            onClick={() => {
              addExcerpt(quote);
              dismiss();
            }}
          >
            <TextQuote size={16} />
            引用
            <KeyHint keys="⇧ ⌘ L" />
          </button>
          <span className="vertical-line" />
          <IconButton
            label="复制所选文字"
            icon={Copy}
            size={16}
            onClick={() => {
              void copy(quote.text);
              dismiss();
            }}
          />
          <IconButton
            label="复制为引用"
            className="as-quote"
            icon={Quote}
            size={15}
            onClick={() => {
              void copy(
                quote.text
                  .split("\n")
                  .map((t) => "> " + t)
                  .join("\n"),
              );
              dismiss();
            }}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}
