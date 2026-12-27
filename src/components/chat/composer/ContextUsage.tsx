import { useMemo, useState } from "react";
import { ChevronRight, Settings } from "lucide-react";
import { ModalFrame, Picker, Popover, Toggle } from "@/components/ui/Controls";
import { planAutoModels, lastModel } from "@/lib/autoRoute";
import { useAvailableModels } from "@/stores/registry";
import { getModel } from "@/data/catalog";
import {
  selectedSkills,
  conversationGuidance,
  conversationHistory,
  skillDirectives,
  questionText,
} from "@/lib/conversationContext";
import { useSettings } from "@/stores/settings";
import { useGeneration, setGeneration } from "@/stores/generation";
import { useAssistants, mentionedAssistant } from "@/stores/assistants";
import { useMemories } from "@/stores/memories";
import { useSkills } from "@/stores/skills";
import { activeThread, currentDraft, currentOptions, useChat, libraryIds } from "@/stores/chat";
import { openSettings } from "@/stores/studio";
import { estimateTokens, modelInstructions } from "../../../../shared/context";

function useContext() {
  const thread = useChat(activeThread);
  const draft = useChat(currentDraft);
  const options = useChat(currentOptions);
  const files = useChat(libraryIds);
  const current = useChat((s) => s.assistant);
  const agents = useAssistants((s) => s.items);
  const mention = mentionedAssistant(draft.text, agents);
  const agent = mention ?? agents.find((a) => a.id === current);
  const models = useAvailableModels();
  const preferred = getModel(mention?.model ?? options.modelId);
  const s = useSettings(),
    g = useGeneration();
  const skills = useSkills((s) => s.items);
  const memory = useMemories((s) => s.items);
  const { limitTurns, history } = g;
  const previous = useMemo(() => {
    const { history: messages } = conversationHistory(
      thread?.turns ?? [],
      { limitTurns, history },
      files,
    );
    return {
      count: messages.length / 2,
      tokens: messages.reduce((n, m) => n + estimateTokens(m.text), 0),
    };
  }, [thread?.turns, files, limitTurns, history]);
  const auto = options.autoModel && !mention?.model && !preferred.image;
  const model =
    (auto &&
      planAutoModels(preferred, models, draft, options, s.auxiliary.vision, g, {
        active: selectedSkills(options, mention, s.installed),
        historyTokens: previous.tokens,
        previous: lastModel(thread?.turns),
      }).fallback) ||
    preferred;
  const guidance = useMemo(() => {
    const personal = [...(options.personal ?? []), ...(mention?.personal ?? [])];
    const tools = [...selectedSkills(options, mention, s.installed)];
    const { system, memories } = conversationGuidance(s, g, agent, personal, skills, memory);
    const text = modelInstructions({
      system,
      tools,
      skillOptions: skillDirectives(tools, g),
      search: { locale: g.searchLocale, region: g.searchRegion },
    });
    return {
      memories,
      tokens: estimateTokens(text),
      drawing: model.image || tools.includes("draw"),
    };
  }, [agent, mention, skills, s, g, options, memory, model.image]);
  const prompt = agent ? draft.text.replace("@" + agent.name, "").trim() : draft.text;
  const input = estimateTokens(questionText(prompt, draft.quotes));
  const total = previous.tokens + guidance.tokens + input;
  const capacity = model.context * 1000;
  const percent = capacity ? Math.min(100, (100 * total) / capacity) : 0;
  const warning = percent >= s.contextWarnThreshold;
  return {
    model,
    previous,
    guidance,
    input,
    total,
    capacity,
    percent,
    warning,
    auto,
  };
}

function ContextDetails({
  data,
  close,
}: {
  data: ReturnType<typeof useContext>;
  close: () => void;
}) {
  const { model, previous, guidance, input, total, capacity, percent, warning, auto } = data;
  const g = useGeneration();
  const distribution = [
    ["历史对话 · " + previous.count + " 轮", previous.tokens, "#4785ee"],
    ["系统指令与偏好", guidance.tokens, "#986be5"],
    ["本轮输入与引用", input, "#19b498"],
  ] as const;
  const detail = (key: "models" | "memory") => {
    close();
    openSettings(key);
  };
  const rates = [...new Set([5, 10, 20, 50, g.history])].sort((a, b) => a - b);
  return (
    <div className="prompt-details">
      <div className="row spread">
        <b>预计使用 {percent > 0 && percent < 0.1 ? "< 0.1" : percent.toFixed(1)}%</b>
        <span className="caption">
          {total.toLocaleString()} / {model.context}K tokens
        </span>
      </div>
      <div
        className="prompt-distribution"
        role="meter"
        aria-label="预计上下文占比"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {distribution.map(
          ([label, count, color]) =>
            count > 0 && (
              <i
                key={label}
                style={{
                  background: color,
                  width: (100 * count) / Math.max(1, total, capacity) + "%",
                }}
              />
            ),
        )}
      </div>
      <div className="prompt-legend">
        {distribution.map(([label, count, color]) => (
          <div className="row" key={label}>
            <i style={{ background: color }} />
            {label}
            <span className="flex-one" />
            {count.toLocaleString()}
          </div>
        ))}
      </div>
      <p className="caption">
        {auto ? "Auto 发送时选模，暂按 " : "按 "}
        {model.name} 估算。用量未计入压缩、附件和工具结果。
      </p>
      {g.autoCompress && previous.count > 1 && percent >= g.compressAt ? (
        <p className="caption">预计发送时会将较早的对话整理成摘要，原文仍会保留。</p>
      ) : (
        warning && (
          <p className="prompt-warning">上下文接近上限，可减少携带的历史轮数或开始新对话。</p>
        )
      )}
      <section>
        <div className="row spread">
          <b>模型偏好</b>
          <button className="link row" onClick={() => detail("models")}>
            <Settings size={13} />
            全部设置
          </button>
        </div>
        <div className="row spread">
          携带历史
          <Picker
            label="携带历史"
            value={g.limitTurns ? String(g.history) : "all"}
            items={[
              ["all", "全部轮次"],
              ...rates.map((n) => [String(n), "最近 " + n + " 轮"] as const),
            ]}
            onChange={(val) =>
              setGeneration(
                val === "all" ? { limitTurns: false } : { limitTurns: true, history: Number(val) },
              )
            }
          />
        </div>
        <div className="row spread">
          <span>
            自动压缩 {g.autoCompress && <small className="caption"> · {g.compressAt}%</small>}
          </span>
          <Toggle
            label="自动压缩上下文"
            value={g.autoCompress}
            onChange={(autoCompress) => setGeneration({ autoCompress })}
          />
        </div>
      </section>
      <section>
        <button className="row spread" onClick={() => detail("memory")}>
          <b>引用记忆 · {guidance.memories.length}</b>
          <span className="row caption">
            管理 <ChevronRight size={13} />
          </span>
        </button>
        {guidance.memories.map((item) => (
          <p key={item.id} className="caption">
            {item.text}
          </p>
        ))}
      </section>
    </div>
  );
}

export function ContextDialog({ close }: { close: () => void }) {
  const data = useContext();
  return (
    <ModalFrame title="上下文用量" onClose={close} autoFocus={false} className="prompt-dialog">
      <ContextDetails data={data} close={close} />
    </ModalFrame>
  );
}
export function ContextUsage() {
  const data = useContext();
  const { percent, warning } = data;
  const [open, setOpen] = useState(false);
  if (data.guidance.drawing || !data.capacity) return null;
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      align="center"
      side="top"
      className="context-pop"
      hint={warning ? "上下文接近上限" : "查看上下文用量"}
      trigger={
        <button
          className="icon-btn context-ring"
          data-warning={warning}
          aria-label="查看上下文用量"
        >
          <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden>
            <circle r="6.7" cx="9" cy="9" fill="none" stroke="var(--border)" strokeWidth="2" />
            <circle
              r="6.7"
              cx="9"
              cy="9"
              fill="none"
              stroke={warning ? "#cd7718" : "var(--secondary)"}
              strokeLinecap="round"
              strokeWidth="2"
              pathLength={100}
              strokeDasharray={Math.max(1, percent) + " 100"}
              transform="rotate(-90 9 9)"
            />
          </svg>
          {warning && <small>{Math.round(percent)}%</small>}
        </button>
      }
    >
      <ContextDetails data={data} close={() => setOpen(false)} />
    </Popover>
  );
}
