import { calendarDay } from "@/lib/calendar";
import { emojiPath } from "@/lib/assets";
import { useSettings } from "@/stores/settings";
import { useShallow } from "zustand/react/shallow";
import { useState } from "react";
import { ChevronRight, Files, MessagesSquare } from "lucide-react";
import { getModel } from "@/data/catalog";
import { photoUrl } from "@/data/research";
import { dateLabel, timeLabel } from "@/lib/actions";
import type { Thread, WorkspaceFile } from "@/lib/types";
import { activeReply, libraryIds, libraryFiles, openThread, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { topicIcon } from "@/components/shell/navigation";
import { FileIcon, SourceMark } from "@/components/ui/Identity";

function when(time: number) {
  const timezone = useSettings.getState().timezone;
  const days = calendarDay(Date.now(), timezone) - calendarDay(time, timezone);
  return days <= 0 ? timeLabel(time) : days === 1 ? "昨天" : dateLabel(time);
}

function Preview({ thread }: { thread: Thread }) {
  const turn = thread.turns.at(-1)!;
  const reply = activeReply(turn);
  const liveFiles = useChat(libraryIds);
  const blocks = reply.blocks;
  const photos = blocks.find((b) => b.kind === "photos");
  if (photos?.items[0])
    return <img referrerPolicy="no-referrer" src={photoUrl(photos.items[0])} alt="" />;
  const chart = blocks.find((b) => b.kind === "chart")?.chart;
  if (chart) {
    const values = chart.series[0].values;
    return (
      <span className="recent-bars">
        {values.slice(0, 20).map((n, i) => (
          <i
            key={i}
            style={{ height: (Math.abs(n) / Math.max(1, ...values.map(Math.abs))) * 100 + "%" }}
          />
        ))}
      </span>
    );
  }
  if (reply.sources.length && !reply.stopped)
    return (
      <span className="recent-sites">
        {reply.sources.slice(0, 4).map((s) => (
          <SourceMark source={s} key={s.id} />
        ))}
      </span>
    );
  const file = blocks.flatMap((b) =>
    b.kind === "file" && liveFiles.has(b.file.id) ? [b.file] : [],
  )[0];
  if (file?.kind === "image" && file.url) return <img src={file.url} alt="" />;
  if (file) return <FileIcon kind={file.kind} />;
  const code = blocks
    .find((b) => b.kind === "markdown")
    ?.text.match(/\x60{3}\w+\n([\s\S]+?)\n/)?.[1];
  if (code)
    return (
      <span className="recent-snippet">
        <span>{code.split(" ")[0]}</span> {code.slice(code.indexOf(" ") + 1)}
      </span>
    );
  return <img className="recent-emoji" src={emojiPath(topicIcon(thread))} alt="" />;
}

function RecentTopic({ thread }: { thread: Thread }) {
  const turn = thread.turns.at(-1)!;
  const reply = activeReply(turn);
  return (
    <button
      className="recent-tile"
      aria-label={"继续对话，" + thread.title}
      onClick={() => openThread(thread.id, thread.turns.length > 1 ? turn.id : undefined)}
    >
      <span className="recent-art" aria-hidden>
        <Preview thread={thread} />
      </span>
      <span className="recent-name truncate">{thread.title}</span>
      <span className="recent-meta">
        <span className="truncate">{reply.stopped ? "已中断" : getModel(reply.modelId).name}</span>
        <time>{when(thread.updatedAt)}</time>
      </span>
    </button>
  );
}

function RecentFile({ file }: { file: WorkspaceFile }) {
  return (
    <button
      className="recent-tile"
      aria-label={"预览文件，" + file.name}
      onClick={() => ui.panel({ type: "file", file })}
    >
      <span className="recent-art" aria-hidden>
        {file.kind === "image" && file.url ? (
          <img src={file.url} alt="" />
        ) : (
          <FileIcon kind={file.kind} />
        )}
      </span>
      <span className="recent-name truncate">{file.name}</span>
      <span className="recent-meta">
        <span className="truncate">{file.size}</span>
        <time>{when(file.createdAt)}</time>
      </span>
    </button>
  );
}

export function Recent() {
  const count = useSettings((p) => p.recentCount);
  const [files, setFiles] = useState(false);
  const threads = useChat((s) => s.threads);
  const recent = useChat(useShallow((s) => libraryFiles(s).slice(0, count)));
  const topics = [...threads].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, count);
  return (
    <section className="recent" aria-label="最近记录">
      <div className="row spread recent-head">
        <div className="row">
          <button aria-pressed={!files} onClick={() => setFiles(false)}>
            <MessagesSquare size={15} />
            最近对话
          </button>
          <button aria-pressed={files} onClick={() => setFiles(true)}>
            <Files size={15} />
            最近文件
          </button>
        </div>
        <button onClick={() => (files ? ui.navigate("files") : ui.show({ type: "search" }))}>
          查看全部
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="recent-strip" key={String(files)}>
        {files
          ? recent.map((file) => <RecentFile file={file} key={file.id} />)
          : topics.map((thread) => <RecentTopic thread={thread} key={thread.id} />)}
        {!(files ? recent : topics).length && (
          <div className="caption">还没有{files ? "可预览的文件" : "最近对话"}</div>
        )}
      </div>
    </section>
  );
}
