import { Check, Clock3, Columns2, Copy, Square, Sparkles } from "lucide-react";
import { useState } from "react";
import { getModel } from "@/data/catalog";
import { copy } from "@/lib/actions";
import { replyText } from "@/lib/progress";
import { stopSpeech } from "@/lib/speech";
import type { Turn } from "@/lib/types";
import {
  activeThread,
  regenerate,
  resolveApproval,
  stop,
  updateTurn,
  useChat,
} from "@/stores/chat";
import { useAvailableModels } from "@/stores/providers";
import { ui } from "@/stores/ui";
import { ContentBlock } from "../chat/Message";
import { ModelChoice } from "../settings/ModelChoice";
import { IconButton, ModalFrame, Picker } from "../ui/Controls";
import { ModelIcon } from "../ui/Identity";
import "@/styles/compare.css";

const close = () => ui.show(null);
function CompareView({ turn }: { turn: Turn }) {
  const versions = turn.replies;
  const run = useChat((s) => s.run);
  const models = useAvailableModels();
  const [model, choose] = useState(
    () =>
      models.find((m) => m.id !== versions[turn.current].modelId && !m.image)?.id ||
      versions[turn.current].modelId,
  );
  const [left, pickLeft] = useState(turn.current ? turn.current - 1 : versions.length > 1 ? 1 : 0);
  const [right, pickRight] = useState(turn.current || 0);
  const compare = versions.length > 1;
  function add() {
    if (run) return;
    stopSpeech();
    const count = versions.length;
    regenerate(turn.id, model);
    const active = useChat.getState().run;
    if (active?.turnId === turn.id) {
      pickLeft(turn.current);
      pickRight(count);
      ui.show({ type: "compare", turnId: turn.id });
    }
  }
  function select(i: number) {
    stopSpeech();
    updateTurn(turn.id, { current: i });
    close();
  }
  function article(index: number, side: "left" | "right") {
    const r = versions[index] || versions.at(-1)!;
    const selected = index === turn.current;
    const live = run?.replyId === r.id;
    const title = side === "left" ? "左侧" : "右侧";
    const list = versions.map(
      (v, i) => [String(i), "v" + (i + 1) + " · " + getModel(v.modelId).name] as [string, string],
    );
    return (
      <article key={side} className="compare-version" data-current={selected}>
        <header>
          <ModelIcon id={r.modelId} size={22} />
          <div className="flex-one">
            <Picker
              label={title + "版本"}
              items={list}
              value={String(index)}
              onChange={(value) => {
                const other = side === "left" ? right : left;
                if (+value === other) (side === "left" ? pickRight : pickLeft)(index);
                (side === "left" ? pickLeft : pickRight)(+value);
              }}
            />
            <div className="row caption">
              <span className="truncate">{getModel(r.modelId).family}</span>
              <Clock3 size={12} />
              {live ? "生成中" : r.duration + " s"}
              {r.usage?.output ? " · " + r.usage.output + " tokens" : ""}
            </div>
          </div>
          <IconButton
            label={"复制" + title + "回答"}
            icon={Copy}
            disabled={!r.blocks.length}
            onClick={() => copy(replyText(r))}
          />
        </header>
        <div className="compare-body" key={r.id}>
          {r.blocks.map((block, i) => (
            <ContentBlock
              block={block}
              key={i}
              reply={r}
              partial={live && i === r.blocks.length - 1}
            />
          ))}
          {live && run?.stage === "approval" ? (
            <div className="tool-approval">
              <p>{r.steps[run.doneSteps]?.detail || "等待批准技能调用"}</p>
              <div className="row">
                <button className="btn sm" onClick={() => resolveApproval(r.id, false)}>
                  跳过
                </button>
                <button className="btn primary sm" onClick={() => resolveApproval(r.id, true)}>
                  允许一次
                </button>
              </div>
            </div>
          ) : (
            live &&
            !r.blocks.length && (
              <div role="status" className="caption">
                {r.steps.at(-1)?.running || "正在思考…"}
              </div>
            )
          )}
          {r.stopped && <p className="caption">{r.error || "已停止生成"}</p>}
        </div>
        <button
          className="compare-select row"
          disabled={!!run || selected}
          onClick={() => select(index)}
        >
          {selected && <Check size={15} />}
          {selected ? "当前版本" : "使用此版本继续对话"}
        </button>
      </article>
    );
  }
  return (
    <ModalFrame
      title="对比回答"
      className={"compare-modal" + (compare ? " has-pair" : "")}
      onClose={close}
      autoFocus={false}
    >
      <div className="compare-prompt">{turn.prompt}</div>
      <div className="compare-columns">
        {article(left, "left")}
        {compare ? article(right, "right") : null}
      </div>
      <footer className="modal-footer">
        <span className="row caption flex-one">
          <Columns2 size={15} />{" "}
          {compare
            ? "选择版本用于后续对话，其他回答仍会保留。"
            : "用另一个模型回答同一问题，对比两份结果。"}
        </span>
        {!run && (
          <ModelChoice label="对比模型" value={model} change={choose} filter={(m) => !m.image} />
        )}
        {run ? (
          <button className="btn" disabled={run.turnId !== turn.id} onClick={stop}>
            <Square size={14} />
            停止生成
          </button>
        ) : (
          <button
            className="btn primary"
            disabled={!models.some((m) => m.id === model && !m.image)}
            onClick={add}
          >
            <Sparkles size={14} />
            生成版本
          </button>
        )}
      </footer>
    </ModalFrame>
  );
}
export default function Compare({ id }: { id: string }) {
  const turn = useChat((s) => activeThread(s)?.turns.find((t) => t.id === id));
  return turn ? <CompareView turn={turn} /> : null;
}
