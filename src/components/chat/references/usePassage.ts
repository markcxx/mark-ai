import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { autoUpdate, computePosition, offset, flip, shift } from "@floating-ui/dom";
import { activeReply, activeThread, useChat } from "@/stores/chat";
import { useView } from "@/stores/ui";
import type { Excerpt } from "@/lib/types";

export interface Passage {
  quote: Excerpt;
  range: Range;
  context: Element;
  start: boolean;
}

// Only one answer can own a passage. Footnote numbers are UI, not part of the quotation.
function readPassage(): Passage | undefined {
  const selection = getSelection();
  if (!selection?.rangeCount || selection.isCollapsed || useView.getState().modal) return;
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer;
  const parent = ancestor instanceof Element ? ancestor : ancestor.parentElement;
  const context = parent?.closest(
    ".message-scroll :is(.answer-body .rich-text,.bubble,.translation .rich-text)",
  );
  const id = context?.closest<HTMLElement>("[data-turn]")?.dataset.turn;
  const turn = activeThread(useChat.getState())?.turns.find((item) => item.id === id);
  if (!context || !turn || !range.getClientRects().length) return;
  const clone = range.cloneContents();
  const refs = clone.querySelectorAll("[data-citation],.table-copy");
  refs.forEach((node) => node.remove());
  const text = (refs.length ? clone.textContent : selection.toString())?.trim();
  if (!text) return;
  const reply = context.closest(".question") ? undefined : activeReply(turn);
  const quote = {
    turnId: turn.id,
    text,
    replyId: reply?.id,
    modelId: reply?.modelId,
    time: reply?.time ?? turn.time,
  };
  return {
    quote,
    range: range.cloneRange(),
    context,
    start:
      selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset,
  };
}

export function usePassage() {
  const [passage, update] = useState<Passage>();
  const [writing, compose] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const previous = useRef<Passage | undefined>(undefined);
  const active = useRef(false);
  function dismiss() {
    active.current = false;
    previous.current = undefined;
    update(undefined);
    compose(false);
    getSelection()?.removeAllRanges();
  }
  function ask() {
    active.current = true;
    compose(true);
  }
  useEffect(() => {
    let timer = 0,
      dragging = false;
    function sync() {
      if (active.current || dragging) return;
      const next = readPassage();
      previous.current = next;
      update(next);
    }
    function schedule() {
      window.clearTimeout(timer);
      if (active.current || dragging) return;
      timer = window.setTimeout(sync, matchMedia("(pointer:coarse)").matches ? 160 : 36);
    }
    function down(e: PointerEvent) {
      if (surface.current?.contains(e.target as Node)) return;
      active.current = false;
      dragging = true;
      previous.current = undefined;
      compose(false);
      update(undefined);
    }
    const up = () => {
      dragging = false;
      schedule();
    };
    function key(e: KeyboardEvent) {
      if (!previous.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }
    }
    document.addEventListener("selectionchange", schedule);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    document.addEventListener("keydown", key, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
      document.removeEventListener("keydown", key, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (!passage || !surface.current) return;
    const { context, range, start } = passage;
    const element = surface.current;
    let live = true;
    const touch = matchMedia("(pointer:coarse)").matches;
    const anchor = {
      contextElement: context,
      getBoundingClientRect: () => {
        const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 1);
        return rects.at(start ? 0 : -1) ?? range.getBoundingClientRect();
      },
    };
    const resize = autoUpdate(anchor, element, () => {
      const bounds = context.closest(".message-scroll")?.getBoundingClientRect();
      const rect = anchor.getBoundingClientRect();
      if (!context.isConnected || !bounds || rect.bottom < bounds.top || rect.top > bounds.bottom) {
        if (!active.current) element.style.visibility = "hidden";
        return;
      }
      const padding = {
        left: 10,
        right: 10,
        top: bounds.top + 6,
        bottom: Math.max(12, innerHeight - bounds.bottom + 4),
      };
      void computePosition(anchor, element, {
        strategy: "fixed",
        placement:
          touch || writing || (!start && range.getBoundingClientRect().height > rect.height * 1.7)
            ? "bottom"
            : "top",
        middleware: [
          offset(touch ? 27 : 9),
          flip({ padding }),
          shift({ padding, crossAxis: true }),
        ],
      }).then(({ x, y, placement }) => {
        if (!live) return;
        element.dataset.placement = placement;
        Object.assign(element.style, {
          left: Math.round(x) + "px",
          top: Math.round(y) + "px",
          visibility: "visible",
        });
      });
    });
    return () => {
      live = false;
      resize();
    };
  }, [passage, writing]);
  return { passage, surface, dismiss, ask, writing };
}
