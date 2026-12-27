import { matchesModel } from "@/lib/model-search";
import { useStudio } from "@/stores/studio";
import { parameterFields } from "@/components/studio/search";
import { useState } from "react";
import {
  ArrowUpRight,
  Boxes,
  ChevronDown,
  Cpu,
  RotateCcw,
  Route,
  SlidersHorizontal,
  Star,
  Wrench,
} from "lucide-react";
import { getModel, tools } from "@/data/catalog";
import { ModelIcon } from "@/components/ui/Identity";
import { IconButton, Picker, Segments, Toggle } from "@/components/ui/Controls";
import { Jump, PageActions, Section, Slider, TextTabs } from "@/components/studio/Elements";
import { FilterInput } from "@/components/studio/SplitView";
import { useAvailableModels } from "@/stores/providers";
import { setGeneration, sampling, useGeneration } from "@/stores/generation";
import { setPrefs, useSettings, favorite } from "@/stores/settings";
import { leaveStudio, openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { Row, SwitchRow } from "./Rows";
import { ModelChoice } from "./ModelChoice";

function Parameters() {
  const config = useGeneration();
  const [advanced, expand] = useState(
    () => useStudio.getState().route?.target?.endsWith("惩罚") ?? false,
  );
  const modes = {
    precise: { temperature: 0.2, topP: 0.8 },
    balanced: { temperature: 0.7, topP: 1 },
    creative: { temperature: 1.2, topP: 1 },
  };
  return (
    <>
      <Section
        title="生成参数"
        icon={SlidersHorizontal}
        aside={
          <button
            className="plain-btn caption"
            onClick={() =>
              setGeneration({
                ...sampling,
                profile: "balanced",
                reasoningEffort: "medium",
                responseFormat: "text",
                seed: "",
                stopSequences: "",
              })
            }
          >
            <RotateCcw size={13} />
            恢复默认
          </button>
        }
      >
        <Row title="采样预设" help="预设会调整温度与核采样值">
          <Segments
            label="采样预设"
            value={config.profile}
            onChange={(profile) =>
              setGeneration({ profile, ...modes[profile as keyof typeof modes] })
            }
            items={[
              ["precise", "精确"],
              ["balanced", "平衡"],
              ["creative", "创意"],
            ]}
          />
        </Row>
        <Row title="温度" help="较低的值适合事实问答，较高的值适合创意表达">
          <Slider
            label="温度"
            value={config.temperature}
            min={0}
            max={2}
            step={0.05}
            change={(temperature) => setGeneration({ temperature, profile: "custom" })}
          />
        </Row>
        <Row title="核采样（Top P）" help="按累积概率限制候选词的范围">
          <Slider
            label="核采样"
            value={config.topP}
            min={0.05}
            max={1}
            step={0.05}
            change={(topP) => setGeneration({ topP, profile: "custom" })}
          />
        </Row>
        <Row title="推理强度预算" help="控制支持深度思考的模型在推理阶段投入的计算额度">
          <Segments
            label="推理强度预算"
            value={config.reasoningEffort}
            items={[
              ["low", "轻量"],
              ["medium", "标准"],
              ["high", "深度"],
            ]}
            onChange={(reasoningEffort) => setGeneration({ reasoningEffort })}
          />
        </Row>
        <Row title="最大输出长度" help="单次回复允许生成的 Token 数">
          <Picker
            label="最大输出长度"
            value={String(config.maxOutput)}
            items={["1024", "2048", "4096", "8192", "16384", "32768", "65536"].map((n) => [
              n,
              Number(n).toLocaleString() + " tokens",
            ])}
            onChange={(v) => setGeneration({ maxOutput: +v })}
          />
        </Row>
        <Row title="响应格式" help="结构化 JSON 模式适合数据提取与程序化处理场景">
          <Segments
            label="响应格式"
            value={config.responseFormat}
            items={[
              ["text", "默认文本"],
              ["json", "JSON 模式"],
            ]}
            onChange={(responseFormat) => setGeneration({ responseFormat })}
          />
        </Row>
        <SwitchRow
          title="流式响应"
          help="关闭后一次性展示回复"
          value={config.stream}
          change={(stream) => setGeneration({ stream })}
        />
        <button
          className="config-more row"
          aria-expanded={advanced}
          onClick={() => expand(!advanced)}
        >
          <ChevronDown className="disclose" size={14} />
          {advanced ? "收起" : "展开"}高级参数
        </button>
        {advanced && (
          <>
            <Row title="频率惩罚" help="降低高频用词反复出现的概率">
              <Slider
                label="频率惩罚"
                min={-2}
                max={2}
                step={0.1}
                value={config.frequencyPenalty}
                change={(frequencyPenalty) => setGeneration({ frequencyPenalty })}
              />
            </Row>
            <Row title="存在惩罚" help="鼓励回复涉及新的主题">
              <Slider
                label="存在惩罚"
                min={-2}
                max={2}
                step={0.1}
                value={config.presencePenalty}
                change={(presencePenalty) => setGeneration({ presencePenalty })}
              />
            </Row>
            <Row title="随机种子" help="指定整数种子可尽量复现相同的采样结果（留空为随机）">
              <input
                className="field latin"
                aria-label="随机种子"
                placeholder="例如 42（留空自动）"
                value={config.seed}
                maxLength={16}
                onChange={(e) => setGeneration({ seed: e.target.value.replace(/[^\d]/g, "") })}
              />
            </Row>
            <Row title="停止序列" help="遇到指定字符串时立即结束生成，多个值用逗号隔开">
              <input
                className="field latin"
                aria-label="停止序列"
                placeholder="例如 ###, END"
                value={config.stopSequences}
                maxLength={80}
                onChange={(e) => setGeneration({ stopSequences: e.target.value })}
              />
            </Row>
            <Row stack title="默认系统指令" help="保留为新对话的基础指令">
              <textarea
                className="field"
                aria-label="默认系统指令"
                placeholder="输入要在每次对话开始时使用的指令"
                value={config.systemPrompt}
                onChange={(e) => setGeneration({ systemPrompt: e.target.value })}
                rows={4}
              />
            </Row>
          </>
        )}
      </Section>
      <Section title="上下文管理" icon={Cpu}>
        <SwitchRow
          title="限制历史消息轮数"
          value={config.limitTurns}
          change={(limitTurns) => setGeneration({ limitTurns })}
        />
        {config.limitTurns && (
          <Row title="保留最近对话">
            <Slider
              label="保留最近对话"
              min={1}
              max={100}
              value={config.history}
              unit=" 轮"
              change={(history) => setGeneration({ history })}
            />
          </Row>
        )}
        <SwitchRow
          title="自动压缩上下文"
          help="接近模型窗口上限时汇总较早的内容"
          value={config.autoCompress}
          change={(autoCompress) => setGeneration({ autoCompress })}
        />
        {config.autoCompress && (
          <Row title="压缩触发比例">
            <Slider
              label="压缩触发比例"
              min={40}
              max={95}
              step={5}
              value={config.compressAt}
              unit="%"
              change={(compressAt) => setGeneration({ compressAt })}
            />
          </Row>
        )}
      </Section>
    </>
  );
}

export function ModelSettings() {
  const s = useSettings();
  const gen = useGeneration();
  const models = useAvailableModels();
  const enabled = tools.filter((t) => t.id !== "web" && s.installed.includes(t.id));
  const model = getModel(s.defaultModel);
  const target = useStudio((st) => st.route?.target);
  const [tab, toggle] = useState(
    target === "可用模型"
      ? "models"
      : parameterFields.includes(target ?? "")
        ? "parameters"
        : "defaults",
  );
  const [query, setQuery] = useState("");
  const [cap, setCap] = useState("all");

  const favCount = s.favorites.filter((id) => models.some((m) => m.id === id)).length;
  const filteredModels = models.filter((m) => {
    if (cap === "fav" && !s.favorites.includes(m.id)) return false;
    if (cap !== "all" && cap !== "fav" && !m.features.includes(cap)) return false;
    return matchesModel(m, query);
  });

  return (
    <>
      <PageActions
        stats={[
          { label: "可用模型", value: models.length },
          { label: "已收藏", value: favCount },
          { label: "默认技能", value: s.defaultTools.length },
          { label: "温度", value: gen.temperature },
        ]}
      />
      <TextTabs
        label="模型设置分类"
        value={tab}
        onChange={toggle}
        options={[
          ["defaults", "默认配置"],
          ["models", "收藏模型", favCount],
          ["parameters", "生成参数"],
        ]}
      />
      {tab === "defaults" ? (
        <>
          <Section
            title="对话模型"
            icon={Boxes}
            aside={
              <Jump
                onClick={() => {
                  leaveStudio();
                  ui.navigate("models");
                }}
              >
                浏览模型库
              </Jump>
            }
          >
            <Row title="默认模型" help="新建对话时使用，不影响现有对话">
              <ModelChoice
                label="默认模型"
                filter={(m) => !m.image}
                value={s.defaultModel}
                change={(defaultModel) => setPrefs({ defaultModel })}
              />
            </Row>
            <div className="selected-model-info row">
              <ModelIcon id={model.id} size={30} />
              <div className="flex-one">
                <b className="latin">{model.name}</b>
                <p>{model.description}</p>
              </div>
              <div className="model-flags row">
                {(model.image ? model.features : [model.context + "K", ...model.features]).map(
                  (tag) => (
                    <span key={tag} data-feature={tag}>
                      {tag}
                    </span>
                  ),
                )}
              </div>
            </div>
            <Row title="默认思考方式">
              <Segments
                label="默认思考方式"
                value={s.newThinking}
                onChange={(newThinking) => setPrefs({ newThinking })}
                items={[
                  ["quick", "快速"],
                  ["auto", "自动"],
                  ["deep", "深度"],
                ]}
              />
            </Row>
            <Row title="服务模型" help="分别设置标题、翻译、摘要、图片理解和生成所用的模型。">
              <button className="btn" onClick={() => openSettings("services")}>
                服务模型
                <ArrowUpRight />
              </button>
            </Row>
          </Section>

          <Section title="智能路由策略" icon={Route} tone="violet">
            <SwitchRow
              title="轻量模型判断意图"
              help="在发送时为 Auto 选模和自动搜索判断一次。轻量模型会收到本轮提问片段，短问题还会附上上一问片段。不含附件正文、引用和助手回复。关闭后使用本地规则。"
              value={gen.intentRouting}
              change={(intentRouting) => setGeneration({ intentRouting })}
            />
            <Row
              title="Auto 模型路由偏好"
              help="日常问答优先轻量模型，编程优先代码能力，复杂推理可选旗舰模型。开启深度思考后，优先在同档模型中选择支持推理的型号。"
            >
              <Segments
                label="Auto 模型路由偏好"
                value={gen.autoRouteMode}
                items={[
                  ["quality", "质量优先"],
                  ["balanced", "均衡"],
                  ["speed", "速度优先"],
                ]}
                onChange={(autoRouteMode) => setGeneration({ autoRouteMode })}
              />
            </Row>
            <SwitchRow
              title="包含图片时自动切换视觉模型"
              help="可在服务模型中指定优先使用的视觉模型。"
              value={gen.autoVisionRoute}
              change={(autoVisionRoute) => setGeneration({ autoVisionRoute })}
            />
            <SwitchRow
              title="超长文档自动切换大上下文模型"
              help="输入估算超出所选模型容量时，优先选择上下文更大的模型。"
              value={gen.autoLongCtxRoute}
              change={(autoLongCtxRoute) => setGeneration({ autoLongCtxRoute })}
            />
          </Section>

          <Section
            title="默认技能"
            tone="emerald"
            icon={Wrench}
            aside={<Jump onClick={() => openSettings("tools")}>管理技能</Jump>}
          >
            <SwitchRow
              title="联网搜索"
              help="新建对话时允许搜索网页"
              value={s.defaultSearch}
              change={(defaultSearch) => setPrefs({ defaultSearch })}
            />
            {enabled.map((t) => (
              <div key={t.id} className="row settings-tool">
                <t.icon size={18} />
                <span className="flex-one">
                  <b>{t.name}</b>
                  <p>{t.description}</p>
                </span>
                <Toggle
                  label={t.name}
                  value={s.defaultTools.includes(t.id)}
                  onChange={(v) =>
                    setPrefs({
                      defaultTools: v
                        ? [...s.defaultTools, t.id]
                        : s.defaultTools.filter((id) => id !== t.id),
                    })
                  }
                />
              </div>
            ))}
            {!enabled.length && (
              <div className="empty">
                尚未添加技能
                <button className="link" onClick={() => openSettings("tools")}>
                  选择技能
                </button>
              </div>
            )}
          </Section>
        </>
      ) : tab === "models" ? (
        <Section
          title="可用模型"
          icon={Star}
          description="收藏后，模型会固定显示在输入框的选择器顶部。"
        >
          <div
            className="row spread"
            style={{ paddingBlock: "14px 10px", gap: 10, flexWrap: "wrap" }}
          >
            <FilterInput label="搜索模型名称或厂商" value={query} change={setQuery} />
            <div className="filter-line">
              {[
                ["all", "全部"],
                ["fav", "仅收藏"],
                ["视觉", "视觉"],
                ["推理", "推理"],
                ["工具", "工具"],
              ].map(([id, label]) => (
                <button key={id} aria-pressed={cap === id} onClick={() => setCap(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {filteredModels.map((m) => (
            <div className="row settings-tool" key={m.id}>
              <ModelIcon id={m.id} size={22} />
              <div className="flex-one">
                <b className="latin">{m.name}</b>
                <p>
                  {m.family} · {m.image ? "绘图" : m.context + "K"}
                </p>
              </div>
              <div className="model-flags row">
                {m.features.map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </div>
              <IconButton
                icon={Star}
                size={17}
                className="star-button"
                label={(s.favorites.includes(m.id) ? "取消收藏 " : "收藏 ") + m.name}
                active={s.favorites.includes(m.id)}
                onClick={() => favorite(m.id)}
              />
            </div>
          ))}
          {!filteredModels.length && (
            <div className="empty">
              没有符合条件的模型
              <button
                className="link"
                onClick={() => {
                  setQuery("");
                  setCap("all");
                }}
              >
                清空筛选
              </button>
            </div>
          )}
        </Section>
      ) : (
        <Parameters />
      )}
    </>
  );
}
