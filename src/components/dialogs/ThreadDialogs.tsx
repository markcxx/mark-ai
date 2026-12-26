import { useSettings } from "@/stores/settings";
import { suggestTitle } from "@/lib/thread-title";
import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { ModalFrame, IconButton } from "@/components/ui/Controls";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { topicIcon, customIcons } from "@/components/shell/navigation";
import { ModelIcon } from "@/components/ui/Identity";
import { dateLabel, timeLabel, copy } from "@/lib/actions";
import { getModel } from "@/data/catalog";
import { visibleSteps } from "@/lib/progress";
import { findReply, updateThread, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import type { Modal } from "@/lib/types";

const close = () => ui.show(null);
export function Confirm({ modal }: { modal: Extract<Modal, { type: "confirm" }> }) {
  return (
    <ModalFrame title={modal.title} onClose={close} className="confirm">
      <div className="modal-body row">
        <TriangleAlert size={18} />
        <p>{modal.detail}</p>
      </div>
      <div className="modal-footer">
        <button autoFocus className="btn" onClick={close}>
          取消
        </button>
        <button
          className="btn destructive"
          onClick={() => {
            close();
            modal.onConfirm();
          }}
        >
          {modal.action}
        </button>
      </div>
    </ModalFrame>
  );
}

export function Rename({ id }: { id: string }) {
  const thread = useChat((s) => s.threads.find((t) => t.id === id));
  const existing = thread?.title ?? "";
  const [emoji, setEmoji] = useState(thread ? topicIcon(thread) : customIcons[0]);
  const [title, setTitle] = useState(existing);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  async function generate() {
    if (!thread || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const candidate = await suggestTitle(
        thread,
        useSettings.getState().auxiliary.title,
        controller.signal,
      );
      if (!controller.signal.aborted) setTitle((value) => (value === title ? candidate : value));
    } catch {
      if (!controller.signal.aborted) toast.error("未生成标题，请稍后重试或手动输入");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function save() {
    if (!title.trim()) return;
    updateThread(id, { title: title.trim(), titleSource: "manual", emoji });
    close();
    toast.success("已重命名对话");
  }
  return (
    <ModalFrame title="重命名对话" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="modal-body">
          <div className="row">
            <EmojiPicker label="选择话题图标" value={emoji} change={setEmoji} items={customIcons} />
            <label className="field row flex-one">
              <input
                className="flex-one"
                autoFocus
                onFocus={(e) => e.target.select()}
                aria-label="对话名称"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
              />
              <span className="caption">{title.length}/80</span>
            </label>
          </div>
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="plain-btn"
            style={{ marginRight: "auto" }}
            disabled={busy || !thread?.turns.length}
            onClick={generate}
          >
            <Sparkles size={15} />
            {busy ? "生成中…" : "生成标题"}
          </button>
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!title.trim()}>
            保存
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
export function Details({ id }: { id: string }) {
  const timing = useSettings((s) => s.showLatencyDetails);
  const reply = useChat((s) => findReply(s, id));
  const turn = useChat((s) =>
    s.threads
      .find((t) => t.id === s.activeId)
      ?.turns.find((t) => t.replies.some((r) => r.id === id)),
  );
  if (!reply || !turn) return null;
  const model = getModel(reply.modelId);
  const steps = visibleSteps(reply, reply.stopped);
  const failed = steps.some((s) => s.failed);
  const declined = steps.some((s) => s.consent === "declined");
  return (
    <ModalFrame title="消息详情" onClose={close}>
      <div className="modal-body">
        <div className="row details-model">
          <ModelIcon id={model.id} size={30} />
          <div className="flex-one">
            <div className="latin">
              <b>{model.name}</b>
            </div>
            <span className="caption">
              {model.family} · {model.context}K
            </span>
          </div>
          {reply.stopped ? (
            <span className="caption">未完成</span>
          ) : declined ? (
            <span className="caption">已跳过技能</span>
          ) : failed ? (
            <span className="row danger">
              <CircleAlert size={14} />
              工具失败
            </span>
          ) : (
            <span className="row success">
              <Check size={14} />
              已完成
            </span>
          )}
        </div>
        <dl className="key-values">
          <dt>生成时间</dt>
          <dd>
            {dateLabel(reply.time)} {timeLabel(reply.time)}
          </dd>
          <dt>版本</dt>
          <dd>
            {turn.current + 1} / {turn.replies.length}
          </dd>
          <dt>总耗时</dt>
          <dd>{reply.stopped ? "中断" : reply.duration + " 秒"}</dd>
          {timing && reply.firstTokenMs !== undefined && (
            <>
              <dt>首字响应</dt>
              <dd>{reply.firstTokenMs.toLocaleString()} ms</dd>
            </>
          )}
          {timing && !!reply.usage?.output && reply.duration > 0 && (
            <>
              <dt>平均输出速度</dt>
              <dd>{(reply.usage.output / reply.duration).toFixed(1)} tokens/s</dd>
            </>
          )}
          <dt>完成调用</dt>
          <dd>
            {steps.filter((s) => !s.failed && s.consent !== "declined").length} 次
            {failed ? "，另有失败步骤" : ""}
          </dd>
          <dt>输入</dt>
          <dd>{reply.usage ? reply.usage.input.toLocaleString() + " tokens" : "模型未返回用量"}</dd>
          <dt>输出</dt>
          <dd>
            {reply.usage ? reply.usage.output.toLocaleString() + " tokens" : "模型未返回用量"}
          </dd>
        </dl>
        <div className="row message-id">
          <code className="truncate flex-one">{reply.id}</code>
          <IconButton label="复制消息 ID" icon={Copy} size={14} onClick={() => copy(reply.id)} />
        </div>
      </div>
    </ModalFrame>
  );
}
