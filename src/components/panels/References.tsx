import { libraryIds } from "@/stores/chat";
import {
  BookOpen,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Globe,
  MessageSquareText,
  PenLine,
} from "lucide-react";
import { ui } from "@/stores/ui";
import { activeReply, activeThread, findReply, setDraft, useChat } from "@/stores/chat";
import { useOverlay } from "@/hooks/useViewport";
import { ModelIcon, FileIcon, SourceStack } from "@/components/ui/Identity";
import { dateLabel, timeLabel } from "@/lib/actions";
import { getModel } from "@/data/catalog";
import { visibleSteps } from "@/lib/progress";
import type { Panel } from "@/lib/types";
import { CallData } from "./CallData";
import { IconButton } from "@/components/ui/Controls";
import { Gallery } from "@/components/chat/Attachments";
import { stepIcon } from "@/components/chat/Trace";

export function ToolInfo({ panel }: { panel: Extract<Panel, { type: "tool" }> }) {
  const reply = useChat((s) => findReply(s, panel.replyId));
  const run = useChat((s) => (s.run?.replyId === panel.replyId ? s.run : undefined));
  const turn = useChat((s) =>
    activeThread(s)?.turns.find((t) => activeReply(t).id === panel.replyId),
  );
  const liveFiles = useChat(libraryIds);
  const { step } = panel;
  const Icon = stepIcon(step.kind);
  if (!reply) return <div className="empty">未找到调用详情</div>;
  const prompt =
    step.kind === "search"
      ? "检索词"
      : step.kind === "read"
        ? "参考站点"
        : step.failed
          ? "错误详情"
          : "执行结果";
  const steps = visibleSteps(reply, run ?? reply.stopped);
  const callIndex = steps.indexOf(step);
  const finalCall = reply.steps.findLast((s) => s.kind === step.kind) === step;
  const blocks = reply.blocks.filter((block) => {
    if (block.kind === "file")
      return liveFiles.has(block.file.id) && finalCall && ["draw", "canvas"].includes(step.kind);
    return block.kind === step.kind || (step.kind === "calculator" && block.kind === "calculation");
  });
  const go = (index: number) => ui.replacePanel({ ...panel, step: steps[index] });
  const links = reply.sources.filter((source) => step.sourceIds?.includes(source.id));
  return (
    <div className="inspector-scroll tool-detail">
      {reply.steps.length > 1 && (
        <div className="row step-nav">
          <span className="caption flex-one">
            工具调用 · {callIndex + 1} / {reply.steps.length}
          </span>
          <IconButton
            icon={ChevronLeft}
            size={16}
            label="上一个调用"
            disabled={callIndex <= 0}
            onClick={() => go(callIndex - 1)}
          />
          <IconButton
            icon={ChevronRight}
            size={16}
            label="下一个调用"
            disabled={callIndex >= steps.length - 1}
            onClick={() => go(callIndex + 1)}
          />
        </div>
      )}
      <div className="step-banner">
        <Icon size={25} />
        <div>
          <h3>{step.title}</h3>
          <div className="caption row">
            {step.consent === "declined" ? (
              <span>已取消</span>
            ) : step.failed ? (
              <span className="row danger">
                <CircleAlert size={14} />
                失败
              </span>
            ) : (
              <span className="row success">
                <CheckCheck size={14} />
                完成
              </span>
            )}
            · {step.duration} 秒
          </div>
        </div>
      </div>
      <section>
        <h4>{prompt}</h4>
        <p className={step.failed ? "danger" : ""}>{step.detail}</p>
      </section>
      <dl className="key-values">
        <dt>发起模型</dt>
        <dd className="row">
          <ModelIcon id={reply.modelId} />
          {getModel(reply.modelId).name}
        </dd>
        <dt>开始时间</dt>
        <dd>
          {dateLabel(reply.time)} {timeLabel(reply.time)}
        </dd>
      </dl>
      {links.length > 0 && (
        <button
          className="panel-link"
          onClick={() => ui.drill({ type: "sources", replyId: reply.id })}
        >
          <SourceStack sources={links} />
          <span className="flex-one">{links.length} 个网页来源</span>
          <ChevronRight size={15} />
        </button>
      )}
      {blocks.map((b, i) => {
        if (b.kind === "photos") return <Gallery items={b.items} key={i} />;
        if (b.kind === "file")
          return (
            <button
              className="panel-link"
              key={i}
              onClick={() => ui.drill({ type: "file", file: b.file })}
            >
              <FileIcon kind={b.file.kind} />
              <span className="flex-one truncate">{b.file.name}</span>
              <ChevronRight size={14} />
            </button>
          );
        if (b.kind === "chart" && step.kind === "chart")
          return (
            <button
              className="panel-link"
              key={i}
              onClick={() => ui.drill({ type: "chart", chart: b.chart })}
            >
              <Icon size={17} />
              <span className="flex-one truncate">{b.chart.title}</span>
              <ChevronRight size={14} />
            </button>
          );
        return null;
      })}
      {step.failed && turn && (
        <div className="call-failure">
          {step.error && <p className="danger">{step.error}</p>}
          <p className="caption">可调整问题或技能设置后重新发送，原来的记录会保留。</p>
          <button
            className="btn sm"
            onClick={() => {
              setDraft({ text: turn.prompt, example: undefined });
              ui.panel(null);
              ui.focus();
            }}
          >
            <PenLine />
            修改后重试
          </button>
        </div>
      )}
      <CallData prompt={turn?.prompt ?? ""} step={step} sources={links} blocks={blocks} />
    </div>
  );
}

export function Outline() {
  const liveFiles = useChat(libraryIds);
  const thread = useChat(activeThread);
  const run = useChat((s) => s.run);
  const overlay = useOverlay();
  if (!thread) return null;
  const model = getModel(thread.options.modelId);
  const turns = thread.turns.map((turn) => {
    const reply = activeReply(turn);
    const progress = reply.id === run?.replyId ? run : reply.stopped;
    return {
      turn,
      reply,
      steps: visibleSteps(reply, progress),
      blocks: reply.blocks,
    };
  });
  const files = turns
    .flatMap(({ turn, blocks }) => [
      ...turn.files,
      ...blocks.flatMap((b) => (b.kind === "file" ? [b.file] : [])),
    ])
    .filter((f) => liveFiles.has(f.id));
  const sources = turns.filter((t) => t.steps.some((s) => s.kind === "search"));
  const jump = (id: string) => {
    if (overlay) ui.panel(null);
    ui.jump(id);
  };
  return (
    <div className="inspector-scroll outline">
      <section>
        <h3>{thread.title}</h3>
        <div className="row caption">
          <ModelIcon id={model.id} size={16} />
          {model.name}
          <span>·</span>
          {dateLabel(thread.updatedAt)} {timeLabel(thread.updatedAt)}
        </div>
      </section>
      <section>
        <h4>
          <MessageSquareText size={15} />
          对话目录 <span>{turns.length}</span>
        </h4>
        {turns.map(({ turn }, i) => (
          <button key={turn.id} className="panel-link" onClick={() => jump(turn.id)}>
            <span className="source-no">{i + 1}</span>
            <span className="truncate flex-one">{turn.prompt}</span>
            <ChevronRight size={14} />
          </button>
        ))}
      </section>
      <section>
        <h4>
          <BookOpen size={15} />
          会话文件 <span>{files.length}</span>
        </h4>
        {files.map((file, index) => (
          <button
            key={index}
            className="panel-link"
            onClick={() => ui.drill({ type: "file", file })}
          >
            <FileIcon kind={file.kind} />
            <span className="flex-one truncate">{file.name}</span>
            <ChevronRight size={14} />
          </button>
        ))}
        {!files.length && <span className="caption">没有附件或生成文件</span>}
      </section>
      {sources.length > 0 && (
        <section>
          <h4>
            <Globe size={15} />
            网页来源
          </h4>
          {sources.map(({ turn, reply }) => (
            <button
              className="panel-link"
              key={turn.id}
              onClick={() => ui.drill({ type: "sources", replyId: reply.id })}
            >
              <SourceStack sources={reply.sources} />
              <span className="truncate flex-one">{turn.prompt}</span>
              <span className="caption">{reply.sources.length}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
