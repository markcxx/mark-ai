import { useAssistants } from "@/stores/assistants";
import { Portrait } from "@/components/agents/Portrait";
import { streamingText } from "@/lib/answerText";
import { memo, useState } from "react";
import {
  ArrowRightLeft,
  Sparkles,
  ListEnd,
  Check,
  ChevronDown,
  CirclePause,
  Play,
  RefreshCw,
  X,
} from "lucide-react";
import clsx from "clsx";
import {
  useChat,
  activeThread,
  activeReply,
  setDraft,
  regenerate,
  resume,
  updateReply,
  resolveApproval,
} from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { useView, ui } from "@/stores/ui";
import { ModelIcon } from "@/components/ui/Identity";
import { IconButton } from "@/components/ui/Controls";
import { getModel, getTool } from "@/data/catalog";
import { timeLabel } from "@/lib/actions";
import type { Block, Reply, Turn } from "@/lib/types";
import { RouteInfo } from "./RouteInfo";
import { Trace } from "./Trace";
import { RichText } from "./RichText";
import { Calculation, Chart } from "./Artifacts";
import { ImageResult, ImagePending } from "./ImageResult";
import { FileRow, Gallery } from "./Attachments";
import { Excerpts } from "./references/Excerpts";
import { NarrationBar } from "./NarrationBar";
import { stopSpeech } from "@/lib/speech";
import { ReplyEditor, FoldedMessage } from "./ReplyEditor";
import { MessageActions } from "./MessageActions";

export function ContentBlock({
  block,
  reply,
  partial = false,
}: {
  block: Block;
  reply: Reply;
  partial?: boolean;
}) {
  const previews = useSettings((s) => s.imagePreview);
  const [showAll, show] = useState(false);
  switch (block.kind) {
    case "markdown":
      return (
        <RichText
          text={partial ? streamingText(block.text) : block.text}
          streamingSource={partial ? block.text : undefined}
          reply={reply}
        />
      );
    case "photos":
      return previews || showAll ? (
        <Gallery items={block.items} />
      ) : (
        <button className="btn sm" onClick={() => show(true)}>
          查看 {block.items.length} 张图片
        </button>
      );
    case "file":
      if (block.file.kind === "image" && block.file.origin === "output")
        return <ImageResult file={block.file} modelId={reply.modelId} />;
      return <FileRow file={block.file} />;
    case "chart":
      return <Chart chart={block.chart} />;
    case "calculation":
      return <Calculation expression={block.expression} result={block.result} />;
  }
}

function EditPrompt({ turn, onClose }: { turn: Turn; onClose: () => void }) {
  const [text, setText] = useState(turn.prompt);
  return (
    <form
      className="edit-prompt"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) {
          regenerate(turn.id, undefined, text.trim());
          onClose();
        }
      }}
    >
      <textarea
        autoFocus
        aria-label="编辑问题内容"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      />
      <div className="row">
        <span className="flex-one caption">将重新生成这条回复</span>
        <button type="button" className="btn sm" onClick={onClose}>
          取消
        </button>
        <button disabled={!text.trim()} className="btn primary sm">
          保存并发送
        </button>
      </div>
    </form>
  );
}
function Translation({ turn, reply }: { turn: Turn; reply: Reply }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="translation">
      <div className="row">
        <button className="row flex-one" aria-expanded={open} onClick={() => setOpen(!open)}>
          <ArrowRightLeft size={15} />
          {reply.translationLang}译文
          <ChevronDown size={14} className="disclose" />
        </button>
        {reply.translator && (
          <span className="caption latin truncate translation-model">{reply.translator}</span>
        )}
        <IconButton
          label="移除译文"
          icon={X}
          size={14}
          onClick={() =>
            updateReply(turn.id, {
              translation: undefined,
              translationLang: undefined,
              translator: undefined,
            })
          }
        />
      </div>
      {open && <RichText text={reply.translation!} />}
    </section>
  );
}
function Response({ turn }: { turn: Turn }) {
  const reply = activeReply(turn);
  const [mode, view] = useState<"read" | "edit" | "fold">("read");
  const find = useView((s) => s.find);
  const agent = useAssistants((s) => s.items.find((a) => a.id === reply.assistant));
  const run = useChat((s) => (s.run?.replyId === reply.id ? s.run : null));
  const progress = run ?? reply.stopped;
  const showTime = useSettings((s) => s.timeStamps);
  const suggest = useSettings((s) => s.nextPrompts);
  const latest = useChat(
    (s) => s.threads.find((t) => t.id === s.activeId)?.turns.at(-1)?.id === turn.id,
  );
  const anyRun = useChat((s) => !!s.run);
  const selecting =
    run &&
    reply.autoModel &&
    !reply.routing &&
    !reply.blocks.length &&
    !reply.steps.length &&
    !reply.thoughts?.length;
  const blocks = reply.blocks;
  const writing = run?.stage === "writing";
  const current = run && reply.steps[run.doneSteps];
  const tool = current?.askTool ? getTool(current.askTool) : undefined;
  return (
    <article className="response" data-reply={reply.id}>
      <div className="assistant-mark">
        {agent ? (
          <Portrait icon={agent.icon} size={27} />
        ) : selecting ? (
          <Sparkles size={22} className="muted" />
        ) : (
          <ModelIcon id={reply.modelId} size={25} />
        )}
      </div>
      <div className="response-inner">
        <div className="assistant-heading">
          <span className="model-name truncate">
            {agent?.name || (selecting ? "Auto" : getModel(reply.modelId).name)}
          </span>
          {reply.edited && <span className="caption">已编辑</span>}
          {selecting ? (
            <span className="caption shimmer">正在选择模型</span>
          ) : (
            agent && <span className="caption latin truncate">{getModel(reply.modelId).name}</span>
          )}
          <RouteInfo reply={reply} />
          {showTime && (
            <time dateTime={new Date(reply.time).toISOString()}>{timeLabel(reply.time)}</time>
          )}
        </div>
        {!run && mode === "edit" ? (
          <ReplyEditor turn={turn} close={() => view("read")} />
        ) : !run && !find && mode === "fold" ? (
          <FoldedMessage turn={turn} open={() => view("read")} />
        ) : (
          <>
            <Trace reply={reply} progress={progress} playing={!!run} />
            {run?.stage === "approval" && (
              <section className="tool-approval" aria-label="确认工具操作">
                <div className="row">
                  {tool ? <tool.icon size={20} /> : null}
                  <div className="flex-one">
                    <b>{tool ? "允许运行" + tool.name + "？" : "允许本次调用？"}</b>
                    <p className="caption">{current?.detail || current?.title} · 仅限本次操作</p>
                  </div>
                </div>
                <div className="row">
                  <button className="btn sm" onClick={() => resolveApproval(reply.id, false)}>
                    跳过
                  </button>
                  <button
                    className="btn primary sm"
                    onClick={() => resolveApproval(reply.id, true)}
                  >
                    允许一次
                  </button>
                </div>
              </section>
            )}
            <div className={clsx("answer-body", writing && "typing")} aria-busy={!!run}>
              {run?.stage === "tools" && current?.kind === "draw" && !blocks.length && (
                <ImagePending label={current.running} />
              )}
              {blocks.map((block, i) => (
                <div key={i} className="answer-part" data-kind={block.kind}>
                  <ContentBlock
                    block={block}
                    reply={reply}
                    partial={!!run && i === blocks.length - 1}
                  />
                </div>
              ))}
              {run &&
                !blocks.length &&
                !reply.summary &&
                !reply.thoughts?.length &&
                !reply.steps.length && (
                  <span className="writing-dots" aria-label="正在输出">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
            </div>
            {reply.stopped && (
              <div className="interruption">
                <span>
                  <CirclePause size={15} />
                  {reply.error || "已停止生成"}
                </span>
                <button className="btn sm" disabled={anyRun} onClick={() => resume(turn)}>
                  <Play />
                  继续生成
                </button>
                <button className="plain-btn" disabled={anyRun} onClick={() => regenerate(turn.id)}>
                  <RefreshCw size={14} />
                  重试
                </button>
              </div>
            )}
            {reply.translation && (
              <Translation key={reply.id + reply.translationLang} turn={turn} reply={reply} />
            )}
            {!run && <NarrationBar replyId={reply.id} />}
            {!run && (
              <MessageActions
                turn={turn}
                onEdit={
                  reply.blocks.some((b) => b.kind === "markdown")
                    ? () => {
                        stopSpeech();
                        view("edit");
                      }
                    : undefined
                }
                onCollapse={() => {
                  stopSpeech();
                  view("fold");
                }}
              />
            )}
            {suggest && latest && !!reply.followups?.length && !run && !reply.stopped && (
              <div className="followups row">
                {reply.followups?.map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setDraft({ text: t, example: undefined });
                      ui.focus();
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}
function TurnSelection({ turn, checked }: { turn: Turn; checked: boolean }) {
  const selected = useView((s) => s.selected);
  const anchor = selected.at(-1);
  function range() {
    const ids = activeThread(useChat.getState())?.turns.map((t) => t.id) ?? [];
    const start = anchor ? ids.indexOf(anchor) : -1;
    const end = ids.indexOf(turn.id);
    if (start < 0 || end < 0) return ui.toggleSelected(turn.id);
    const additions = ids.slice(Math.min(start, end), Math.max(start, end) + 1);
    if (end < start) additions.reverse();
    ui.select([...new Set([...selected, ...additions])]);
  }
  const label = turn.prompt || turn.files[0]?.name || "附件";
  return (
    <>
      <button
        className="turn-select"
        aria-label={"选择 " + label}
        aria-pressed={checked}
        onClick={(e) => (e.shiftKey ? range() : ui.toggleSelected(turn.id))}
      >
        <span>{checked && <Check size={15} />}</span>
      </button>
      {anchor && !checked && (
        <IconButton
          className="select-until"
          label={"选择到这里 · " + label.slice(0, 26)}
          icon={ListEnd}
          size={16}
          onClick={range}
        />
      )}
    </>
  );
}
export const Message = memo(function Message({ turn }: { turn: Turn }) {
  const [folded, fold] = useState(false);
  const find = useView((s) => s.find);
  const [editing, setEditing] = useState(false);
  const selecting = useView((s) => s.selectMode),
    checked = useView((s) => s.selected.includes(turn.id));
  return (
    <section
      data-turn={turn.id}
      className={clsx("turn", selecting && "selectable", checked && "checked")}
    >
      {selecting && <TurnSelection turn={turn} checked={checked} />}
      <article className="question">
        {folded && !find ? (
          <FoldedMessage turn={turn} user open={() => fold(false)} />
        ) : editing ? (
          <EditPrompt turn={turn} onClose={() => setEditing(false)} />
        ) : (
          <>
            <Excerpts quotes={turn.quotes} />
            {turn.files.length > 0 && (
              <div className="attached-files">
                {turn.files.map((file) => (
                  <FileRow key={file.id} compact file={file} />
                ))}
              </div>
            )}
            <div className="bubble">
              {/(^|\n)(?:## |- |> |1\. )|\*\*.+\*\*|~~.+~~|\*[^*]+\*|`.+`/.test(turn.prompt) ? (
                <RichText text={turn.prompt} />
              ) : (
                turn.prompt
              )}
            </div>
            <MessageActions
              user
              turn={turn}
              onCollapse={() => fold(true)}
              onEdit={() => setEditing(true)}
            />
          </>
        )}
      </article>
      <Response key={activeReply(turn).id} turn={turn} />
    </section>
  );
});
