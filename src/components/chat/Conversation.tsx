import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Search,
  Share,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import clsx from "clsx";
import { activeReply, activeThread, useChat } from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { useSettings } from "@/stores/settings";

import { replyText } from "@/lib/progress";
import { confirmRemove, copy, serialize } from "@/lib/actions";
import type { Thread } from "@/lib/types";
import { importFiles } from "@/lib/uploads";
import { IconButton } from "@/components/ui/Controls";
import { Header } from "@/components/shell/Header";
import { Message } from "./Message";
import { useMobile } from "@/hooks/useViewport";
import { QuestionIndex } from "./QuestionIndex";
import { SelectionToolbar } from "./SelectionToolbar";
import { AgentWelcome, AgentHeading, AgentFooter } from "@/components/agents/AgentChat";
import { useCurrentAgent } from "@/hooks/useAgentWorkspace";
import { Welcome } from "./Home";
import "@/styles/welcome.css";
import { Composer, ComposerNotice } from "./composer/Composer";

function SelectionBar({ thread }: { thread: Thread }) {
  const ids = useView((s) => s.selected);
  const all = ids.length === thread.turns.length;
  return (
    <div className="selection-bar">
      <button
        className="row"
        aria-pressed={all}
        onClick={() => ui.select(all ? [] : thread.turns.map((t) => t.id))}
      >
        <span className="check-box">{all && <Check size={14} />}</span>全选
      </button>
      <span className="flex-one caption">已选 {ids.length} 组</span>
      <IconButton
        label="复制所选问答"
        icon={Copy}
        disabled={!ids.length}
        onClick={() => copy(serialize(thread.turns.filter((t) => ids.includes(t.id))))}
      />
      <IconButton
        label="分享所选问答"
        icon={Share}
        disabled={!ids.length}
        onClick={() => ui.show({ type: "share" })}
      />
      <IconButton
        label="导出所选问答"
        icon={Download}
        disabled={!ids.length}
        onClick={() => ui.show({ type: "export" })}
      />
      <IconButton
        label="删除所选问答"
        icon={Trash2}
        disabled={!ids.length}
        className="danger"
        onClick={() => confirmRemove(ids)}
      />
      <IconButton label="退出选择" icon={X} onClick={() => ui.select()} />
    </div>
  );
}

function FindBar({ thread }: { thread: Thread }) {
  const [term, setTerm] = useState("");
  const [index, setIndex] = useState(0);
  const hits = useMemo(
    () =>
      term.trim()
        ? thread.turns.filter((t) =>
            (t.prompt + replyText(activeReply(t)))
              .toLowerCase()
              .includes(term.trim().toLowerCase()),
          )
        : [],
    [term, thread],
  );
  const current = hits[index]?.id;
  useEffect(() => {
    if (current) ui.jump(current);
  }, [current]);
  const move = (step: number) => {
    if (hits.length) setIndex((index + hits.length + step) % hits.length);
  };
  return (
    <div className="find-bar row">
      <Search size={16} />
      <input
        className="flex-one"
        aria-label="在对话中查找"
        placeholder="查找问答"
        autoFocus
        value={term}
        onChange={(e) => {
          setIndex(0);
          setTerm(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") move(e.shiftKey ? -1 : 1);
        }}
      />
      <span className="caption">
        {hits.length ? index + 1 : 0} / {hits.length}
      </span>
      <IconButton
        label="上一个匹配"
        icon={ChevronUp}
        disabled={!hits.length}
        onClick={() => move(-1)}
      />
      <IconButton
        label="下一个匹配"
        icon={ChevronDown}
        disabled={!hits.length}
        onClick={() => move(1)}
      />
      <IconButton label="结束查找" icon={X} onClick={() => ui.find(false)} />
    </div>
  );
}

function MessageList({ thread }: { thread: Thread }) {
  const container = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);
  const scrollTo = useView((s) => s.scrollTo);
  const openFile = useView((s) => (s.panel?.type === "file" ? s.panel.file.id : null));
  useLayoutEffect(() => {
    if (!openFile) return;
    const host = container.current;
    if (!host) return;
    const bringIntoView = () => {
      const target = Array.from(host.querySelectorAll<HTMLElement>("[data-file]")).find(
        (item) => item.dataset.file === openFile,
      );
      if (!target) return;
      const box = target.getBoundingClientRect();
      const bounds = host.getBoundingClientRect();
      if (box.bottom > bounds.bottom - 42) host.scrollTop += box.bottom - bounds.bottom + 70;
      else if (box.top < bounds.top) host.scrollTop += box.top - bounds.top - 48;
    };
    bringIntoView();
    // Keep the clicked document in context as the adjacent pane mounts and text reflows.
    const resize = new ResizeObserver(bringIntoView);
    resize.observe(host);
    const timer = window.setTimeout(() => resize.disconnect(), 580);
    return () => {
      resize.disconnect();
      window.clearTimeout(timer);
    };
  }, [openFile]);
  const index = useSettings((s) => s.questionIndex);
  const mobile = useMobile();
  const auto = useSettings((p) => p.autoScroll);
  const run = useChat((s) => s.run);
  const previous = useRef<string | undefined>(undefined);
  const opening = useRef(true);
  // Each thread mounts its own list. An explicit search or index jump takes priority.
  useLayoutEffect(() => {
    const el = container.current!;
    if (!useView.getState().scrollTo && !useChat.getState().run) el.scrollTop = el.scrollHeight;
    const interacted = () => {
      opening.current = false;
    };
    const events = ["wheel", "pointerdown", "touchstart", "keydown"];
    for (const event of events) el.addEventListener(event, interacted, { passive: true });
    return () => {
      for (const event of events) el.removeEventListener(event, interacted);
    };
  }, []);
  const jumpDown = () => {
    const element = container.current!;
    follow.current = true;
    element.scrollTop = element.scrollHeight;
    setAway(false);
  };
  useLayoutEffect(() => {
    const element = container.current!;
    if (run && previous.current !== run.replyId) {
      follow.current = run.turnId === thread.turns.at(-1)?.id;
      if (!follow.current)
        element
          .querySelector('[data-turn="' + run.turnId + '"]')
          ?.scrollIntoView({ block: "start" });
      else element.scrollTop = element.scrollHeight;
    } else if ((run || previous.current) && auto && follow.current)
      element.scrollTop = element.scrollHeight;
    previous.current = run?.replyId;
  }, [auto, run, thread]);
  useLayoutEffect(() => {
    if (!scrollTo) return;
    const target = container.current?.querySelector<HTMLElement>(
      '[data-turn="' + scrollTo.id + '"]',
    );
    if (!target) return;
    opening.current = false;
    follow.current = false;
    target.scrollIntoView({ block: "start" });
    target.classList.remove("located");
    void target.offsetHeight;
    target.classList.add("located");
  }, [scrollTo]);
  useLayoutEffect(() => {
    const element = container.current!;
    const observer = new ResizeObserver(() => {
      if (follow.current && (useChat.getState().run ? auto : opening.current))
        element.scrollTop = element.scrollHeight;
      setAway(element.scrollHeight - element.clientHeight - element.scrollTop > 100);
    });
    observer.observe(element);
    observer.observe(element.firstElementChild!);
    return () => observer.disconnect();
  }, [auto]);
  return (
    <div className="messages-host">
      <div
        className="message-scroll"
        ref={container}
        onScroll={(e) => {
          const el = e.currentTarget;
          const remainder = el.scrollHeight - el.scrollTop - el.clientHeight;
          follow.current = remainder < 40;
          setAway(remainder > 100);
        }}
      >
        <div className="reading-column">
          {thread.turns.map((turn) => (
            <Message key={turn.id} turn={turn} />
          ))}
        </div>
      </div>
      {index && !mobile && thread.turns.length > 3 && (
        <QuestionIndex host={container} turns={thread.turns} />
      )}
      {away && (
        <IconButton className="jump-bottom" label="回到底部" icon={ArrowDown} onClick={jumpDown} />
      )}
    </div>
  );
}

export function Conversation() {
  const agent = useCurrentAgent();
  const thread = useChat(activeThread);
  const wide = useSettings((p) => p.wide);
  const selecting = useView((s) => s.selectMode),
    find = useView((s) => s.find);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={clsx("conversation", wide && "wide", selecting && "selecting")}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) {
          ui.select();
          void importFiles(e.dataTransfer.files);
        }
      }}
    >
      {agent && !thread ? <AgentHeading agent={agent} /> : <Header />}
      {thread ? (
        <>
          {find && <FindBar thread={thread} />}
          {!selecting && <SelectionToolbar key={"select-" + thread.id} />}
          <MessageList key={thread.id} thread={thread} />
          <div className="compose-dock">
            <div className="reading-column">
              {selecting ? <SelectionBar thread={thread} /> : <Composer key={thread.id} />}
            </div>
            {!selecting &&
              (agent ? (
                <div className="reading-column">
                  <AgentFooter agent={agent} />
                </div>
              ) : (
                <ComposerNotice />
              ))}
          </div>
        </>
      ) : agent ? (
        <AgentWelcome agent={agent} />
      ) : (
        <Welcome />
      )}
      {dragging && (
        <div className="drop-zone">
          <Upload size={26} />
          松开以添加到当前对话<span className="caption">上传到文件库，每条消息最多 4 个附件</span>
        </div>
      )}
    </div>
  );
}
