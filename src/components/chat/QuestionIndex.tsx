import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Turn } from "@/lib/types";
import { ui } from "@/stores/ui";
import "@/styles/question-index.css";

function labelOf(turn: Turn) {
  return (
    turn.prompt.trim().slice(0, 150).replace(/\s+/g, " ") ||
    turn.files[0]?.name ||
    turn.quotes?.[0]?.text.slice(0, 80) ||
    "附件"
  );
}

// Keep the scroll listener independent of token updates. Use a binary search
// over question offsets so each scroll frame measures only a few rows.
function useCurrentQuestion(host: RefObject<HTMLElement | null>, count: number) {
  const [active, setActive] = useState(0);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const list = el.firstElementChild!;
    let frame = 0;
    function measure() {
      frame = 0;
      if (!el) return;
      const bottom = el.scrollHeight - el.clientHeight - el.scrollTop < 2 && el.scrollTop > 1;
      if (bottom) {
        setActive(count - 1);
        return;
      }
      const top = el.getBoundingClientRect().top + Math.min(96, el.clientHeight / 4);
      const rows = list.children;
      let low = 0,
        high = rows.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (rows[mid].getBoundingClientRect().top <= top) low = mid + 1;
        else high = mid;
      }
      setActive(Math.max(0, low - 1));
    }
    function request() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    el.addEventListener("scroll", request, { passive: true });
    const observer = new ResizeObserver(request);
    observer.observe(list);
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", request);
      cancelAnimationFrame(frame);
    };
  }, [host, count]);
  return active;
}

export function QuestionIndex({
  turns,
  host,
}: {
  turns: Turn[];
  host: RefObject<HTMLElement | null>;
}) {
  const current = useCurrentQuestion(host, turns.length);
  const [open, show] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const timer = useRef<number>(undefined);
  const keyboard = useRef(false);
  const start = Math.max(0, Math.min(current - 10, turns.length - 21));
  const cancel = () => window.clearTimeout(timer.current);
  function close() {
    cancel();
    show(false);
    if (keyboard.current) trigger.current?.focus({ preventScroll: true });
    keyboard.current = false;
  }
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const leave = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) show(false);
    };
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        window.clearTimeout(timer.current);
        show(false);
        if (keyboard.current) trigger.current?.focus({ preventScroll: true });
        keyboard.current = false;
      }
    }
    document.addEventListener("pointerdown", leave);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", leave);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const node = panel.current?.querySelector<HTMLButtonElement>('[aria-current="location"]');
    node?.scrollIntoView({ block: "nearest" });
    if (keyboard.current) node?.focus({ preventScroll: true });
  }, [open, current]);
  return (
    <nav
      aria-label="提问导航"
      ref={panel}
      className="question-index"
      onPointerEnter={(e) => {
        cancel();
        if (e.pointerType === "mouse" && !open)
          timer.current = window.setTimeout(() => show(true), 140);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse" || keyboard.current) return;
        cancel();
        timer.current = window.setTimeout(() => show(false), 160);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          keyboard.current = false;
          show(false);
        }
      }}
    >
      <button
        ref={trigger}
        className="question-rail"
        aria-label={"提问索引，当前第 " + (current + 1) + " 条，共 " + turns.length + " 条"}
        aria-expanded={open}
        onClick={(e) => {
          cancel();
          keyboard.current = !e.detail;
          if (open && keyboard.current) close();
          else show(true);
        }}
      >
        {turns.slice(start, start + 21).map((t, i) => (
          <i
            key={t.id}
            data-active={i + start === current}
            style={{ width: Math.min(16, 5 + Math.sqrt(t.prompt.length) * 1.3) }}
          />
        ))}
      </button>
      {open && (
        <div className="question-flyout floating">
          <header className="row spread">
            对话目录{" "}
            <span>
              {current + 1} / {turns.length}
            </span>
          </header>
          <div
            className="question-jumps"
            onKeyDown={(e) => {
              const current = e.target as HTMLElement;
              const next =
                e.key === "ArrowUp"
                  ? current.previousElementSibling
                  : e.key === "ArrowDown"
                    ? current.nextElementSibling
                    : e.key === "Home"
                      ? e.currentTarget.firstElementChild
                      : e.key === "End"
                        ? e.currentTarget.lastElementChild
                        : null;
              if (next instanceof HTMLElement) {
                e.preventDefault();
                next.focus();
              }
            }}
          >
            {turns.map((t, i) => (
              <button
                className="row"
                key={t.id}
                aria-current={current === i ? "location" : undefined}
                onClick={() => {
                  close();
                  ui.jump(t.id);
                }}
              >
                <span>{String(i + 1).padStart(2, "0")}</span>
                <span className="truncate">{labelOf(t)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}
