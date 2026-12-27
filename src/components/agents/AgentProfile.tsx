import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  SquarePen,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  defaultAssistant,
  assistantNameError,
  useAssistants,
  updateAssistant,
  type Assistant,
} from "@/stores/assistants";
import { defaults, beginTopic, fillExample, setDraft, setOptions, useChat } from "@/stores/chat";
import { accessibleModel, useModelFallback } from "@/stores/registry";
import { useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { openSettings } from "@/stores/studio";
import type { Scenario } from "@/lib/types";
import { getExample, getModel } from "@/data/catalog";
import { Picker, IconButton } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { Section, Jump, Slider, TextTabs } from "@/components/studio/Elements";
import { Row, SwitchRow } from "@/components/settings/Rows";
import { ModelChoice } from "@/components/settings/ModelChoice";
import { AssistantAvatar } from "./AssistantAvatar";
import { useSkills } from "@/stores/skills";
import { Portrait } from "./Portrait";

export function editAgent(agent: Assistant, patch: Partial<Assistant>) {
  updateAssistant(agent.id, patch);
  const state = useChat.getState();
  if (state.activeId === "new" && agent.id === state.assistant) {
    if ("model" in patch) {
      const { modelId, autoModel } = defaults();
      setOptions(patch.model ? { modelId: accessibleModel(patch.model) } : { modelId, autoModel });
    }
    if ("web" in patch) setOptions({ web: patch.web });
    if ("personal" in patch) setOptions({ personal: patch.personal ?? [] });
    if ("tools" in patch)
      setOptions({
        tools: patch.tools?.filter((id) => useSettings.getState().installed.includes(id)) ?? [],
      });
  }
}
export function tryPrompt(agent: Assistant, text: string, example?: Scenario) {
  beginTopic(agent.id);
  if (example) fillExample(example);
  else {
    setDraft({ text, example: undefined });
    ui.focus();
  }
}

function Opening({ agent }: { agent: Assistant }) {
  const [question, set] = useState("");
  const questions = agent.questions ?? [];
  return (
    <>
      <Section title="对话开场">
        <Row title="开场白" stack help="紧跟在名字后面，向第一次打开话题的人说明你能提供哪些帮助">
          <textarea
            className="field"
            aria-label="开场白"
            rows={3}
            value={agent.opening ?? ""}
            placeholder={agent.description}
            onChange={(e) => editAgent(agent, { opening: e.target.value })}
          />
        </Row>
        <Row title="建议问题" stack>
          <div className="opening-editor">
            {questions.map((q, i) => (
              <div className="row" key={i}>
                <button className="flex-one truncate" onClick={() => tryPrompt(agent, q)}>
                  {q}
                </button>
                <IconButton
                  icon={X}
                  size={14}
                  label={"移除问题 " + (i + 1)}
                  onClick={() => editAgent(agent, { questions: questions.filter((s) => s !== q) })}
                />
              </div>
            ))}
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!question.trim()) return;
                if (questions.includes(question.trim())) {
                  toast("已添加过这个问题");
                  return;
                }
                editAgent(agent, { questions: [...questions, question.trim()] });
                set("");
              }}
            >
              <input
                className="field flex-one"
                aria-label="新问题"
                maxLength={80}
                placeholder={getExample(agent.example).prompt}
                value={question}
                onChange={(e) => set(e.target.value)}
              />
              <button className="btn" disabled={!question.trim()}>
                <Plus />
                添加
              </button>
            </form>
          </div>
        </Row>
        <Row title="工作状态文案" help="处理工具请求时显示">
          <input
            className="field"
            aria-label="工作状态文案"
            maxLength={24}
            value={agent.status ?? ""}
            placeholder="正在使用工具…"
            onChange={(e) => editAgent(agent, { status: e.target.value })}
          />
        </Row>
      </Section>
      <Section title="开场预览" aside={<Jump onClick={() => beginTopic(agent.id)}>开始对话</Jump>}>
        <div className="agent-intro profile-sample">
          <Portrait icon={agent.icon} size={46} />
          <h2>{agent.name}</h2>
          <p>
            你好，我是 <b>{agent.name}</b>。{agent.opening || agent.description}
          </p>
          {questions.length > 0 && (
            <div className="opening-questions row">
              {questions.map((q) => (
                <button key={q} onClick={() => tryPrompt(agent, q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
export function AgentProfile({ agent }: { agent: Assistant }) {
  const [tab, choose] = useState("basic");
  const [name, setName] = useState(agent.name);
  const resolve = useModelFallback();
  const model = getModel(resolve(agent.model));
  const installed = useSettings((s) => s.installed);
  const patch = (value: Partial<Assistant>) => editAgent(agent, value);
  const personal = useSkills((s) => s.items);
  const enabledCount =
    (agent.tools?.filter((t) => t !== "web" && installed.includes(t)).length ?? 0) +
    Number(agent.web && installed.includes("web")) +
    personal.filter((k) => agent.personal?.includes(k.id)).length;
  const base = defaultAssistant(agent.id);
  function applyName() {
    const next = name.trim() || agent.name;
    const error = assistantNameError(next, agent.id, useAssistants.getState().items);
    if (error) {
      setName(agent.name);
      toast.error(error);
      return;
    }
    setName(next);
    patch({ name: next });
  }
  return (
    <>
      <div className="agent-id row">
        <AssistantAvatar value={agent.icon} change={(icon) => patch({ icon })} />
        <div className="flex-one">
          <h1 className="truncate">{agent.name}</h1>
          <div className="row caption">
            <span className="truncate">{agent.job || "自定义助理"}</span>
            <i /> <ModelIcon id={model.id} size={16} />
            <span className="truncate latin">{model.name}</span>
          </div>
        </div>
        {base && (
          <IconButton
            icon={RotateCcw}
            label="恢复助理默认配置"
            onClick={() =>
              ui.show({
                type: "confirm",
                title: "恢复" + agent.name + "的默认配置？",
                detail: "会恢复头像、模型、技能和开场白，已有话题将保留。",
                action: "恢复配置",
                onConfirm: () => {
                  patch({
                    questions: [],
                    personal: [],
                    status: "",
                    approval: "inherit",
                    temperature: 0.7,

                    memory: true,
                    ...base,
                  });
                  setName(base.name);
                },
              })
            }
          />
        )}
        <button
          className="btn"
          onClick={() => tryPrompt(agent, getExample(agent.example).prompt, agent.example)}
        >
          <MessageSquarePlus />
          试用
        </button>
      </div>
      <TextTabs
        label="助理配置分类"
        value={tab}
        onChange={choose}
        options={[
          ["basic", "基础资料"],
          ["opening", "开场设置"],
          ["model", "模型与参数"],
          ["access", "能力与权限"],
        ]}
      />
      {tab === "basic" ? (
        <>
          <Section title="身份信息">
            <Row title="助理名称">
              <input
                className="field"
                aria-label="助理名称"
                value={name}
                maxLength={24}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={applyName}
              />
            </Row>
            <Row title="角色定位">
              <input
                className="field"
                aria-label="角色定位"
                value={agent.job ?? ""}
                maxLength={28}
                placeholder="为助理添加角色"
                onChange={(e) => patch({ job: e.target.value })}
              />
            </Row>
            <Row title="简短介绍" stack>
              <input
                className="field"
                maxLength={90}
                aria-label="简短介绍"
                value={agent.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Row>
          </Section>
          <Section title="角色指令" aside={<SquarePen size={15} />}>
            <Row
              title="系统提示词"
              help="可编辑此助理专属的指令。会在发送消息时与个人偏好一同应用。"
              stack
            >
              <textarea
                className="field"
                aria-label="系统提示词"
                rows={7}
                placeholder="例如，你是一位写作搭档…"
                value={agent.prompt ?? ""}
                onChange={(e) => patch({ prompt: e.target.value })}
              />
            </Row>
          </Section>
        </>
      ) : tab === "opening" ? (
        <Opening agent={agent} />
      ) : tab === "model" ? (
        <>
          <Section title="默认模型">
            <Row title="语言模型" help="修改只影响此助理的新话题">
              <ModelChoice
                label="助理模型"
                value={agent.model ?? "system"}
                change={(v) => patch({ model: v === "system" ? undefined : v })}
                recommend={[{ key: "system", title: "跟随默认设置" }]}
              />
            </Row>
            <Row title="能力与上下文">
              <div className="row caption">
                {model.features.join(" · ")}
                {!model.image && " · " + model.context + "K"}
              </div>
            </Row>
            <Row title="温度" help="用于配置模型的采样多样性">
              <Slider
                label="助理温度"
                min={0}
                max={2}
                step={0.1}
                value={agent.temperature ?? 0.7}
                change={(temperature) => patch({ temperature })}
              />
            </Row>
            <Row title="其他生成参数">
              <Jump onClick={() => openSettings("models")}>全局模型偏好</Jump>
            </Row>
          </Section>
        </>
      ) : (
        <Section title="执行权限">
          <SwitchRow
            title="联网搜索"
            help="新话题默认开启搜索"
            value={agent.web}
            change={(web) => patch({ web })}
          />
          <SwitchRow
            title="引用偏好记忆"
            help="允许在助理上下文中显示已启用的记忆"
            value={agent.memory ?? true}
            change={(memory) => patch({ memory })}
          />
          <Row title="工具审批">
            <Picker
              label="工具审批"
              value={agent.approval ?? "inherit"}
              items={[
                ["inherit", "跟随工具设置"],
                ["ask", "手动批准"],
                ["auto", "自动批准"],
              ]}
              onChange={(approval) => patch({ approval })}
            />
          </Row>
          <Row title="技能">
            <button className="btn" onClick={() => ui.section("skills")}>
              <Check />
              {enabledCount} 项已启用
              <ArrowUpRight />
            </button>
          </Row>
        </Section>
      )}
    </>
  );
}
