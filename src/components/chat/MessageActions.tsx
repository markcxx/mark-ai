import { narrate, useNarration, stopSpeech } from "@/lib/speech";

import {
  ArrowRightLeft,
  Columns2,
  Brain,
  Braces,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Ellipsis,
  GitBranch,
  ChevronsDownUp,
  Share2,
  Info,
  PenLine,
  Quote,
  RefreshCw,
  RotateCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { Divider, IconButton, Menu, MenuItem, Submenu } from "@/components/ui/Controls";
import { RetryModels } from "./RetryModels";
import { confirmRemove, copy, timeLabel } from "@/lib/actions";
import type { Turn } from "@/lib/types";
import { externalCitations, plainText } from "@/lib/answerText";
import { replyText } from "@/lib/progress";
import { addExcerpt } from "./references/Excerpts";
import { getModel } from "@/data/catalog";
import { TRANSLATION_LANGUAGES } from "../../../shared/translation-languages";
import { useProviders } from "@/stores/registry";
import {
  activeReply,
  branch,
  translate,
  regenerate,
  updateReply,
  updateTurn,
  useChat,
} from "@/stores/chat";
import { ui } from "@/stores/ui";
import { useGeneration } from "@/stores/generation";
import { openSettings } from "@/stores/studio";
import { useSettings } from "@/stores/settings";

export function MessageActions({
  turn,
  onEdit,
  onCollapse,
  user = false,
}: {
  turn: Turn;
  onEdit?: () => void;
  onCollapse: () => void;
  user?: boolean;
}) {
  const reply = activeReply(turn),
    text = user ? turn.prompt : replyText(reply);
  const image =
    !user &&
    reply.blocks.some((b) => b.kind === "file" && b.file.kind === "image") &&
    !reply.blocks.some((b) => b.kind === "markdown");
  const readable = user ? text : image ? "" : plainText(text);
  const playing = useChat((s) => !!s.run);
  const speaking = useNarration((s) => s.replyId === reply.id);
  const quick = useSettings((s) => s.quickActions);
  const compare = useSettings((s) => s.multiModelCompare);
  const stats = useSettings((p) => p.showStats);
  const time = useSettings((p) => p.timeStamps);
  const disabled = useGeneration((s) => s.offTasks.includes("translate"));
  const translator = useSettings((s) => s.auxiliary.translate);
  const system = useProviders((s) => s.facilities.translation);
  const translationModel = getModel(
    translator === "follow"
      ? reply.modelId
      : translator === "system"
        ? system || reply.modelId
        : translator,
  );
  function change(index: number) {
    if (speaking) stopSpeech();
    updateTurn(turn.id, { current: index });
    ui.panel(null);
  }
  const feedback = (value: "up" | "down") => {
    updateReply(turn.id, { feedback: reply.feedback === value ? undefined : value });
    if (reply.feedback !== value) toast("已记录本次反馈");
  };
  const quote = () =>
    addExcerpt({
      turnId: turn.id,
      text: readable,
      replyId: user ? undefined : reply.id,
      time: user ? turn.time : reply.time,
      modelId: user ? undefined : reply.modelId,
    });
  const remember = () => {
    ui.show({ type: "memory", text: readable, assistant: reply.assistant });
  };
  const play = () => {
    if (speaking) stopSpeech();
    else narrate(reply.id, text);
  };
  const inspect = () => ui.show({ type: "compare", turnId: turn.id });
  const languages = (
    <>
      <div className="menu-label truncate">翻译为 · {translationModel.name}</div>
      {TRANSLATION_LANGUAGES.map(({ value, label }) => (
        <MenuItem
          key={value}
          trailing={
            <span className="locale-tag" aria-hidden>
              {value.toUpperCase()}
            </span>
          }
          checked={reply.translationLang === label}
          onSelect={() => void translate(turn, value, label)}
        >
          {label}
        </MenuItem>
      ))}
    </>
  );
  return (
    <div
      data-reading={!user && speaking}
      className={"message-actions" + (user ? " user-actions" : "")}
    >
      {user && time && (
        <time dateTime={new Date(turn.time).toISOString()}>{timeLabel(turn.time)}</time>
      )}
      {!user && turn.replies.length > 1 && (
        <div className="variant">
          <IconButton
            label="上一版"
            size={14}
            icon={ChevronLeft}
            disabled={turn.current === 0 || playing}
            onClick={() => change(turn.current - 1)}
          />
          <span>
            {turn.current + 1} / {turn.replies.length}
          </span>
          <IconButton
            label="下一版"
            size={14}
            icon={ChevronRight}
            disabled={turn.current === turn.replies.length - 1 || playing}
            onClick={() => change(turn.current + 1)}
          />
        </div>
      )}
      {!image && (user || quick.includes("copy")) && (
        <IconButton
          icon={Copy}
          label={user ? "复制问题" : "复制回复"}
          size={15}
          disabled={!readable}
          onClick={() => copy(readable)}
        />
      )}
      {user ? (
        <IconButton label="编辑问题" size={15} icon={PenLine} disabled={playing} onClick={onEdit} />
      ) : (
        <>
          {quick.includes("retry") && (
            <IconButton
              label="重新生成"
              icon={RefreshCw}
              size={15}
              disabled={playing}
              onClick={() => regenerate(turn.id)}
            />
          )}
          {compare && !getModel(reply.modelId).image && (
            <IconButton
              label="对比回答"
              size={15}
              icon={Columns2}
              disabled={playing}
              onClick={inspect}
            />
          )}
          {quick.includes("translate") && !disabled && readable && (
            <Menu
              align="start"
              trigger={<IconButton label="翻译回复" icon={ArrowRightLeft} size={15} />}
            >
              {languages}
            </Menu>
          )}
          {(quick.includes("speak") || speaking) && readable && (
            <IconButton
              label={speaking ? "停止朗读" : "朗读"}
              icon={speaking ? Square : Volume2}
              active={speaking}
              size={15}
              onClick={play}
            />
          )}
          {quick.includes("quote") && readable && (
            <IconButton label="引用回复" icon={Quote} size={15} onClick={quote} />
          )}
          {quick.includes("memory") && readable && (
            <IconButton label="记为偏好" icon={Brain} size={15} onClick={remember} />
          )}
          <div className="desktop-actions">
            <IconButton
              label="有帮助"
              icon={ThumbsUp}
              size={15}
              active={reply.feedback === "up"}
              onClick={() => feedback("up")}
            />
            <IconButton
              label="没帮助"
              icon={ThumbsDown}
              size={15}
              active={reply.feedback === "down"}
              onClick={() => feedback("down")}
            />
          </div>
        </>
      )}
      <Menu
        align={user ? "end" : "start"}
        trigger={<IconButton icon={Ellipsis} size={16} label={user ? "问题操作" : "回复操作"} />}
      >
        {!user && !image && !quick.includes("copy") && (
          <MenuItem icon={Copy} disabled={!readable} onSelect={() => copy(readable)}>
            复制回复
          </MenuItem>
        )}
        {!user && !quick.includes("retry") && (
          <MenuItem icon={RefreshCw} disabled={playing} onSelect={() => regenerate(turn.id)}>
            重新生成
          </MenuItem>
        )}
        {!user && !image && !quick.includes("speak") && (
          <MenuItem icon={Volume2} disabled={!readable} onSelect={play}>
            {speaking ? "停止朗读" : "朗读"}
          </MenuItem>
        )}
        {!user && onEdit && (
          <MenuItem icon={PenLine} disabled={playing} onSelect={onEdit}>
            编辑回复
          </MenuItem>
        )}
        <MenuItem icon={ChevronsDownUp} onSelect={onCollapse}>
          {user ? "收起问题" : "收起回复"}
        </MenuItem>
        {!image && (
          <MenuItem icon={Quote} disabled={!readable} onSelect={quote}>
            引用
          </MenuItem>
        )}
        {!image && (
          <MenuItem icon={Brain} disabled={!readable} onSelect={remember}>
            记为偏好
          </MenuItem>
        )}
        {!user && (
          <>
            <Submenu label={image ? "换个模型绘制" : "换个模型回答"} icon={RotateCw}>
              <RetryModels turnId={turn.id} modelId={reply.modelId} image={image} />
            </Submenu>
            {!image &&
              (disabled ? (
                <MenuItem icon={ArrowRightLeft} onSelect={() => openSettings("services")}>
                  启用翻译模型
                </MenuItem>
              ) : (
                <Submenu icon={ArrowRightLeft} label="翻译回复">
                  {languages}
                </Submenu>
              ))}
            {turn.replies.length > 1 && !getModel(reply.modelId).image && (
              <MenuItem icon={Columns2} onSelect={inspect} disabled={playing}>
                对比回答
              </MenuItem>
            )}
            <MenuItem icon={Info} onSelect={() => ui.show({ type: "details", replyId: reply.id })}>
              消息详情
            </MenuItem>
            {!image && (
              <MenuItem
                icon={Braces}
                disabled={!text}
                onSelect={() => copy(externalCitations(text, reply.sources))}
              >
                复制 Markdown
              </MenuItem>
            )}
            <Divider />
          </>
        )}
        <MenuItem
          icon={Share2}
          disabled={playing}
          onSelect={() => ui.show({ type: "share", turnId: turn.id })}
        >
          分享这组问答
        </MenuItem>
        <MenuItem icon={GitBranch} disabled={playing} onSelect={() => branch(turn.id)}>
          从这里新建分支
        </MenuItem>
        <MenuItem icon={CheckCheck} disabled={playing} onSelect={() => ui.select([turn.id])}>
          选择问答
        </MenuItem>
        <Divider />
        <MenuItem icon={Trash2} disabled={playing} danger onSelect={() => confirmRemove([turn.id])}>
          删除这组问答
        </MenuItem>
      </Menu>
      {!user && stats && (
        <span className="caption stats">
          {reply.usage?.output ? reply.usage.output + " tokens · " : ""}
          {reply.duration}s
        </span>
      )}
    </div>
  );
}
