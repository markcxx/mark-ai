import { useState } from "react";
import { AtSign, BookUser, Check, MessageSquareText, Sliders, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { setPrefs, useSettings } from "@/stores/settings";
import { openSettings } from "@/stores/studio";
import { Picker, Segments } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { BadgeText, Jump, PageActions, Section, Slider } from "@/components/studio/Elements";
import { Row } from "./Rows";

const styles = [
  [
    "normal",
    "自然",
    "表达清楚，详略适中",
    "上午去清水寺，午饭后沿小路步行到祇园。下午留给茶屋和鸭川，不必赶时间。",
  ],
  ["direct", "简洁", "直接给结论和行动项", "上午清水寺，下午祇园，傍晚鸭川。全程步行，少换乘。"],
  [
    "detailed",
    "详尽",
    "补充背景、步骤和理由",
    "建议早上 8 点半到清水寺，通常能避开团队客流。沿着三年坂、二年坂往北走，再经八坂神社进入祇园。这样一路下坡，体力消耗也更小。",
  ],
  [
    "friendly",
    "亲切",
    "语气轻松，像朋友交谈",
    "别把一天排得太满呀。早起逛逛清水寺，下午在祇园挑一家喜欢的茶屋，慢慢等鸭川的日落吧。",
  ],
] as const;

const personaPresets = [
  {
    name: "技术架构师",
    role: "全栈与系统架构师",
    replyStyle: "direct" as const,
    answerStructure: "conclusion" as const,
    emojiStyle: "none" as const,
    instructions: "先给结论与权衡矩阵，再给关键代码片段；明确列出边界条件、性能瓶颈与替代方案。",
  },
  {
    name: "产品经理",
    role: "AI 产品负责人",
    replyStyle: "normal" as const,
    answerStructure: "checklist" as const,
    emojiStyle: "moderate" as const,
    instructions: "站在用户场景与业务目标分析问题，优先使用结构化清单、里程碑和可落地验收标准。",
  },
  {
    name: "学术研究员",
    role: "研究与数据分析师",
    replyStyle: "detailed" as const,
    answerStructure: "guided" as const,
    emojiStyle: "none" as const,
    instructions: "保持严谨客观，区分事实、假设与推论；涉及公式和数据时给出清晰推导和来源说明。",
  },
  {
    name: "内容创意编辑",
    role: "品牌与内容创作者",
    replyStyle: "friendly" as const,
    answerStructure: "auto" as const,
    emojiStyle: "rich" as const,
    instructions: "语言生动有画面感，避免空洞套话，提供多种标题与叙事角度供挑选。",
  },
];

const suggestions = [
  "先说结论，再给理由",
  "优先用中文回答",
  "对比多个方案时使用表格",
  "引用资料时标注出处",
  "涉及代码时默认使用 TypeScript",
  "不确定的内容请直接说明假设",
];

export function Personalize() {
  const s = useSettings();
  const [sample, showSample] = useState(true);
  return (
    <>
      <PageActions
        badge={
          <BadgeText tone="blue">{s.instructions ? "已配置自定义指令" : "默认指令"}</BadgeText>
        }
        actions={
          <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
            {personaPresets.map((p) => (
              <button
                key={p.name}
                type="button"
                className="btn sm"
                onClick={() => {
                  setPrefs({
                    role: p.role,
                    replyStyle: p.replyStyle,
                    answerStructure: p.answerStructure,
                    emojiStyle: p.emojiStyle,
                    instructions: p.instructions,
                  });
                  toast.success("已应用「" + p.name + "」人设模板");
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        }
      />

      <Section
        title="关于你"
        icon={BookUser}
        aside={<Jump onClick={() => openSettings("personal")}>个人资料</Jump>}
      >
        <Row title="称呼" help="显示在新对话的问候中">
          <label className="row field input-prefix">
            <AtSign size={15} />
            <input
              aria-label="称呼"
              placeholder={s.userName}
              value={s.nickname}
              maxLength={18}
              onChange={(e) => setPrefs({ nickname: e.target.value })}
            />
          </label>
        </Row>
        <Row title="职业或角色" help="你的主要工作或关注领域">
          <input
            className="field"
            aria-label="职业或角色"
            placeholder="例如，产品设计师"
            maxLength={45}
            value={s.role}
            onChange={(e) => setPrefs({ role: e.target.value })}
          />
        </Row>
        <Row title="偏好的回复语言" help="自动模式会参考消息使用的语言">
          <Picker
            label="偏好的回复语言"
            value={s.replyLanguage}
            items={[
              "自动",
              "简体中文",
              "繁体中文",
              "English",
              "日本語",
              "한국어",
              "Français",
              "Deutsch",
              "Español",
            ].map((id) => [id, id])}
            onChange={(replyLanguage) => setPrefs({ replyLanguage })}
          />
        </Row>
      </Section>

      <Section
        title="回复风格"
        icon={MessageSquareText}
        aside={
          <button className="plain-btn caption" onClick={() => showSample(!sample)}>
            {sample ? "隐藏示例" : "显示示例"}
          </button>
        }
      >
        <div className="tone-grid">
          {styles.map(([id, name, detail]) => (
            <button
              key={id}
              aria-pressed={id === s.replyStyle}
              onClick={() => setPrefs({ replyStyle: id })}
            >
              <span className="row spread">
                <strong>{name}</strong>
                <span className="small-choice">{id === s.replyStyle && <Check size={11} />}</span>
              </span>
              <p>{detail}</p>
            </button>
          ))}
        </div>
        {sample && (
          <div className="tone-sample">
            <p className="caption">京都一日游怎么安排？</p>
            <div className="row" key={s.replyStyle}>
              <ModelIcon id={s.defaultModel} size={19} />
              <p>{styles.find(([id]) => id === s.replyStyle)?.[3]}</p>
            </div>
          </div>
        )}
        <Row title="回答结构偏好" help="决定回复默认的段落组织与重点呈现方式">
          <Segments
            label="回答结构偏好"
            value={s.answerStructure}
            items={[
              ["auto", "自动"],
              ["conclusion", "结论先行"],
              ["checklist", "分点清单"],
              ["guided", "循序引导"],
            ]}
            onChange={(answerStructure) => setPrefs({ answerStructure })}
          />
        </Row>
        <Row title="Emoji 使用风格" help="控制正文中是否点缀表情符号">
          <Segments
            label="Emoji 使用风格"
            value={s.emojiStyle}
            items={[
              ["none", "不使用"],
              ["moderate", "适度点缀"],
              ["rich", "活跃表达"],
            ]}
            onChange={(emojiStyle) => setPrefs({ emojiStyle })}
          />
        </Row>
      </Section>

      <Section title="表达维度微调" icon={Sliders}>
        <Row title="表达温度" help="0% 冷静理性，100% 热情鼓励">
          <Slider
            label="表达温度"
            min={0}
            max={100}
            step={5}
            unit="%"
            value={s.toneWarmth}
            change={(toneWarmth) => setPrefs({ toneWarmth })}
          />
        </Row>
        <Row title="篇幅精炼度" help="数值越高，回答越精简紧凑">
          <Slider
            label="篇幅精炼度"
            min={0}
            max={100}
            step={5}
            unit="%"
            value={s.toneConciseness}
            change={(toneConciseness) => setPrefs({ toneConciseness })}
          />
        </Row>
        <Row title="专业术语深度" help="数值越高，越倾向使用领域专业术语与底层细节">
          <Slider
            label="专业术语深度"
            min={0}
            max={100}
            step={5}
            unit="%"
            value={s.toneTechnical}
            change={(toneTechnical) => setPrefs({ toneTechnical })}
          />
        </Row>
      </Section>

      <Section
        title="自定义指令"
        icon={Sparkles}
        description="写下希望助手遵循的写作习惯、格式或工作背景。发送消息时会将指令提供给当前模型。"
      >
        <div className="instruction-box">
          <label className="limited-input">
            <textarea
              aria-label="自定义指令"
              className="field"
              placeholder="比如，撰写技术方案时先列出假设和限制…"
              rows={5}
              maxLength={1500}
              value={s.instructions}
              onChange={(e) => setPrefs({ instructions: e.target.value })}
            />
            <span>{s.instructions.length} / 1500</span>
          </label>
          <div className="profile-interests">
            {suggestions.map((t) => (
              <button
                key={t}
                aria-pressed={s.instructions.includes(t)}
                onClick={() =>
                  setPrefs({
                    instructions: (s.instructions.includes(t)
                      ? s.instructions.replace(t, "").replace(/\n\n/g, "\n").trim()
                      : [s.instructions, t].filter(Boolean).join("\n")
                    ).slice(0, 1500),
                  })
                }
              >
                {s.instructions.includes(t) && <Check size={13} />}
                {t}
              </button>
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
