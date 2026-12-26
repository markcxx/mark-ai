import { useEffect, useState } from "react";
import { Check, Eye, Keyboard, MessageSquareText, RotateCcw, Sparkles, Zap } from "lucide-react";
import { setPrefs, useSettings } from "@/stores/settings";
import { openSettings } from "@/stores/studio";
import { getModel } from "@/data/catalog";
import { Jump, Section, Slider } from "@/components/studio/Elements";
import { IconButton, Picker, Segments } from "@/components/ui/Controls";
import { Row, SwitchRow } from "./Rows";
import { SizeControl, TalkSample } from "./ChatSamples";

const actionOptions = [
  ["copy", "复制"],
  ["retry", "重新生成"],
  ["translate", "翻译"],
  ["speak", "朗读"],
  ["quote", "引用"],
  ["memory", "记为偏好"],
] as const;

function MotionSample() {
  const s = useSettings();
  const [key, repeat] = useState(0);
  const [n, count] = useState(0);
  const sample = "将今天的计划整理成三个步骤，先确定目标，再准备资料，最后留出复盘时间。";
  useEffect(() => {
    if (s.speed === "instant" || s.reducedMotion) return;
    count(0);
    let i = 0;
    const timer = setInterval(
      () => {
        count(++i);
        if (i >= sample.length) clearInterval(timer);
      },
      s.speed === "fast" ? 18 : s.speed === "normal" ? 46 : 85,
    );
    return () => clearInterval(timer);
  }, [key, s.speed, s.reducedMotion, sample, s.transition]);
  const shown = s.speed === "instant" || s.reducedMotion ? sample.length : n;
  return (
    <div className="motion-example row">
      <p key={key}>
        {[...sample].map((ch, i) => (
          <span key={i} data-enter={i < shown}>
            {ch}
          </span>
        ))}
      </p>
      <IconButton
        label="重播流式动画"
        icon={RotateCcw}
        size={15}
        onClick={() => repeat((k) => k + 1)}
      />
    </div>
  );
}

export function ConversationSettings() {
  const s = useSettings();
  const model = getModel(s.defaultModel);
  const search = model.features.includes("工具");
  function toggleQuickAction(id: string) {
    const next = s.quickActions.includes(id)
      ? s.quickActions.filter((item) => item !== id)
      : [...s.quickActions, id];
    if (next.length) setPrefs({ quickActions: next });
  }

  return (
    <>
      <Section title="回复" icon={MessageSquareText} tone="orange">
        <Row title="回复语言">
          <Picker
            label="回复语言"
            value={s.replyLanguage}
            onChange={(replyLanguage) => setPrefs({ replyLanguage })}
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
            ].map((lang) => [lang, lang])}
          />
        </Row>
        <SwitchRow
          title="自动生成标题"
          help="首轮对话完成后，自动用轻量模型总结简短的话题标题"
          value={s.autoTitle}
          change={(autoTitle) => setPrefs({ autoTitle })}
        />
        <Row title="默认思考方式">
          <Picker
            label="默认思考方式"
            value={s.newThinking}
            onChange={(newThinking) => setPrefs({ newThinking })}
            items={[
              ["auto", "自动"],
              ["quick", "快速"],
              ["deep", "深度思考"],
            ]}
          />
        </Row>
        <Row title="思考过程展示" help="控制模型返回的推理摘要何时展开">
          <Segments
            label="思考过程展示"
            value={s.thinkingDisplay}
            items={[
              ["expand", "仅思考时展开"],
              ["collapse", "回答完收起"],
              ["always", "始终展开"],
            ]}
            onChange={(thinkingDisplay) => setPrefs({ thinkingDisplay })}
          />
        </Row>
        <SwitchRow
          title="新对话默认联网"
          help={
            search && s.defaultSearchMode === "auto"
              ? "模型按需检索，可在联网搜索设置中调整"
              : "开启后先检索网页，再交给模型回答"
          }
          value={s.defaultSearch}
          change={(defaultSearch) => setPrefs({ defaultSearch })}
        />
        <SwitchRow
          title="渲染数学公式"
          help="使用 KaTeX 自动排版回复中的 LaTeX 数学公式与矩阵"
          value={s.renderMath}
          change={(renderMath) => setPrefs({ renderMath })}
        />
        {s.renderMath && (
          <SwitchRow
            title="支持行内 $ 公式语法"
            help="识别单美元符号包裹的 $E=mc^2$ 行内数学表达式"
            value={s.inlineMath}
            change={(inlineMath) => setPrefs({ inlineMath })}
          />
        )}
        <SwitchRow
          title="自动跟随回复"
          value={s.autoScroll}
          change={(autoScroll) => setPrefs({ autoScroll })}
        />
        <SwitchRow
          title="长对话提问索引"
          help="桌面端提问超过 3 次后，移到对话右侧可以快速跳转"
          value={s.questionIndex}
          change={(questionIndex) => setPrefs({ questionIndex })}
        />
        <Row title="工具执行过程" help="自动模式会在执行时展开步骤，结束后收起">
          <Segments
            label="工具执行过程"
            value={s.trace}
            items={[
              ["auto", "自动"],
              ["open", "始终展开"],
              ["closed", "收起"],
            ]}
            onChange={(trace) => setPrefs({ trace })}
          />
        </Row>
        <SwitchRow
          title="显示工具耗时"
          value={s.showToolDuration}
          change={(showToolDuration) => setPrefs({ showToolDuration })}
        />
        <SwitchRow
          title="显示图片预览"
          help="在生成的回复中直接展示检索到的图片"
          value={s.imagePreview}
          change={(imagePreview) => setPrefs({ imagePreview })}
        />
      </Section>

      <Section
        title="对话辅助"
        icon={Sparkles}
        tone="violet"
        aside={<Jump onClick={() => openSettings("services")}>配置服务模型</Jump>}
      >
        <SwitchRow
          title="推荐追问"
          help="在回复结束后展示可以继续探索的问题"
          value={s.nextPrompts}
          change={(nextPrompts) => setPrefs({ nextPrompts })}
        />
        <SwitchRow
          title="输入补全"
          help="根据输入开头匹配你的历史提问，按 Tab 接受"
          value={s.completion}
          change={(completion) => setPrefs({ completion })}
        />
        <SwitchRow
          title="划词工具栏"
          help="选择消息中的文字，可以就地追问、添加引用和复制"
          value={s.selectionBar}
          change={(selectionBar) => setPrefs({ selectionBar })}
        />
        <Row title="上下文预警阈值" help="当话题上下文接近模型窗口上限时，在输入框旁提示压缩">
          <Slider
            label="上下文预警阈值"
            min={50}
            max={95}
            step={5}
            unit="%"
            value={s.contextWarnThreshold}
            change={(contextWarnThreshold) => setPrefs({ contextWarnThreshold })}
          />
        </Row>
      </Section>

      <Section title="输入与发送" icon={Keyboard} tone="blue">
        <Row
          title="发送快捷键"
          help={s.enterMode === "enter" ? "Shift + Enter 换行" : "Enter 换行"}
        >
          <Picker
            label="发送快捷键"
            value={s.enterMode}
            items={[
              ["enter", "Enter"],
              ["modifier", "⌘ / Ctrl + Enter"],
            ]}
            onChange={(enterMode) => setPrefs({ enterMode })}
          />
        </Row>
        <Row
          title="生成中发送新消息"
          help={
            s.followupMode === "queue"
              ? "当前回复结束后自动发送下一条"
              : "保留当前已生成的部分，立即发送新提问"
          }
        >
          <Segments
            label="生成中发送新消息"
            value={s.followupMode}
            items={[
              ["queue", "排队等待"],
              ["interrupt", "中断并发送"],
            ]}
            onChange={(followupMode) => setPrefs({ followupMode })}
          />
        </Row>
        <SwitchRow
          title="自动保存输入草稿"
          help="切换话题或助理时保留尚未发送的输入内容"
          value={s.autoSaveDraft}
          change={(autoSaveDraft) => setPrefs({ autoSaveDraft })}
        />
        <SwitchRow
          title="长文本转为附件"
          help="粘贴大段内容时自动附加为文本文件"
          value={s.pasteAsFile}
          change={(pasteAsFile) => setPrefs({ pasteAsFile })}
        />
        {s.pasteAsFile && (
          <Row title="自动转换字数">
            <Slider
              label="自动转换字数"
              min={500}
              max={8000}
              step={100}
              value={s.pasteSize}
              change={(pasteSize) => setPrefs({ pasteSize })}
            />
          </Row>
        )}
        <SwitchRow
          title="显示语音输入"
          help="在输入框显示语音录入入口"
          value={s.voiceEntry}
          change={(voiceEntry) => setPrefs({ voiceEntry })}
        />
      </Section>

      <Section title="消息显示" icon={Eye} tone="cyan">
        <SizeControl />
        <TalkSample />
        <SwitchRow
          title="宽屏阅读"
          help="对话与输入框展开至工作区的可用宽度"
          value={s.wide}
          change={(wide) => setPrefs({ wide })}
        />
        <SwitchRow
          title="显示模型图标"
          value={s.showModelIcon}
          change={(showModelIcon) => setPrefs({ showModelIcon })}
        />
        <SwitchRow
          title="显示消息时间"
          help="时间与消息操作栏一起显示"
          value={s.timeStamps}
          change={(timeStamps) => setPrefs({ timeStamps })}
        />
        <SwitchRow
          title="显示外部链接图标"
          help="在正文链接末尾添加跳转标识 ↗"
          value={s.showLinkIcon}
          change={(showLinkIcon) => setPrefs({ showLinkIcon })}
        />
        <SwitchRow
          title="显示消息用量"
          help="在回复底部标注消耗的 Token 和生成耗时"
          value={s.showStats}
          change={(showStats) => setPrefs({ showStats })}
        />
        <Row
          title="消息操作栏"
          help="悬停在问题或回复上时显示时间和操作。触屏设备始终显示常用操作。"
        >
          <Segments
            label="消息操作栏"
            value={s.actionVisibility}
            items={[
              ["always", "始终显示"],
              ["hover", "悬停显示"],
            ]}
            onChange={(actionVisibility) => setPrefs({ actionVisibility })}
          />
        </Row>
        <Row title="快捷操作按钮" help="自定义回复底部直接露出的快捷动作，其余收进更多菜单" stack>
          <div className="profile-interests" style={{ paddingBlock: 2 }}>
            {actionOptions.map(([id, label]) => {
              const on = s.quickActions.includes(id);
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={on}
                  onClick={() => toggleQuickAction(id)}
                >
                  {on && <Check size={12} />}
                  {label}
                </button>
              );
            })}
          </div>
        </Row>
      </Section>

      <Section title="流式输出" icon={Zap} tone="emerald">
        <Row title="流式输出速度">
          <Picker
            label="流式输出速度"
            value={s.speed}
            items={[
              ["slow", "慢速"],
              ["normal", "标准"],
              ["fast", "快速"],
              ["instant", "直接显示"],
            ]}
            onChange={(speed) => setPrefs({ speed })}
          />
        </Row>
        <Row title="文字过渡">
          <Segments
            label="文字过渡"
            items={[
              ["none", "无"],
              ["fade", "淡入"],
              ["smooth", "平滑"],
            ]}
            value={s.transition}
            onChange={(transition) => setPrefs({ transition })}
          />
        </Row>
        <MotionSample />
      </Section>
      <Section title="内容排版">
        <Row title="代码与图表" help="设置高亮配色、代码字号和 Mermaid 流程图">
          <Jump onClick={() => openSettings("rendering")}>调整样式</Jump>
        </Row>
      </Section>
    </>
  );
}
