import { useState } from "react";
import {
  Check,
  ChevronDown,
  ClipboardList,
  CodeXml,
  Compass,
  Cpu,
  FlaskConical,
  Globe,
  Info,
  Keyboard,
  LayoutPanelLeft,
  Monitor,
  PanelLeft,
  PanelsTopLeft,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { copy } from "@/lib/actions";
import { setPrefs, useSettings } from "@/stores/settings";
import { useAvailableModels } from "@/stores/providers";
import { leaveStudio, openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { Brand } from "@/components/ui/Identity";
import { Picker } from "@/components/ui/Controls";
import { BadgeText, Jump, Section, Slider } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { Row, SwitchRow } from "./Rows";
import "@/styles/system-preferences.css";

import { version } from "../../../package.json";
import { useRuntime } from "@/stores/runtime";
import { api, warn } from "@/lib/api";
function ConnectionCheck() {
  const [pending, start] = useState(false);
  const [duration, set] = useState<number>();
  const check = async () => {
    start(true);
    set(undefined);
    const begin = performance.now();
    try {
      await api("status");
      set(Math.round(performance.now() - begin));
      toast.success("工作台服务连接正常");
    } catch (e) {
      warn(e);
    } finally {
      start(false);
    }
  };
  return (
    <button className="btn sm" disabled={pending} onClick={check}>
      <RefreshCw size={13} />
      {pending
        ? "正在检测…"
        : duration !== undefined
          ? "服务正常 · " + duration + " ms"
          : "检测服务连接"}
    </button>
  );
}
function diagnostics() {
  return [
    "MarkAI " + version,
    "视口 " +
      window.innerWidth +
      " × " +
      window.innerHeight +
      " · " +
      window.devicePixelRatio +
      "x",
    "语言 " + navigator.language,
    "主题 " + document.documentElement.dataset.theme,
    "输入设备 " + (matchMedia("(pointer:coarse)").matches ? "触屏" : "鼠标或触控板"),
    "动效 " + (document.documentElement.dataset.reduceMotion === "true" ? "减少" : "开启"),
  ].join("\n");
}

export function Advanced() {
  const s = useSettings();
  const [visible, inspect] = useState(false);
  const models = useAvailableModels();
  const shared = useRuntime((s) => !!s.directory);
  return (
    <>
      <Section
        title="工作台布局"
        icon={LayoutPanelLeft}
        aside={
          <button
            className="plain-btn"
            onClick={() => {
              setPrefs({
                sidebarWidth: 267,
                panelWidth: 0,
                defaultFileZoom: 100,
                wide: false,
                collapsed: false,
              });
              toast.success("已还原布局");
            }}
          >
            还原布局
          </button>
        }
      >
        <div className="workspace-diagram" aria-hidden>
          <div style={{ width: s.collapsed ? "5%" : s.sidebarWidth / 15 + "%" }}>
            <PanelLeft size={15} />
            <i />
            <i />
            <i />
          </div>
          <div>
            <i />
            <i />
            <i />
            <i />
          </div>
          <div style={{ width: s.panelWidth ? s.panelWidth / 20 + "%" : "38%" }}>
            <PanelsTopLeft size={15} />
            <i />
            <i />
          </div>
        </div>
        <SwitchRow
          title="收起侧边栏"
          help="仅保留侧栏图标，适合较窄的工作区。"
          value={s.collapsed}
          change={(collapsed) => setPrefs({ collapsed })}
        />
        {!s.collapsed && (
          <Row title="侧边栏宽度">
            <Slider
              label="侧边栏宽度"
              value={s.sidebarWidth}
              min={212}
              max={340}
              unit=" px"
              change={(sidebarWidth) => setPrefs({ sidebarWidth })}
            />
          </Row>
        )}
        <SwitchRow
          title="宽屏阅读"
          help="让对话和输入框填满工作区宽度。"
          value={s.wide}
          change={(wide) => setPrefs({ wide })}
        />
      </Section>

      <Section title="文件预览" icon={PanelsTopLeft}>
        <SwitchRow
          title="自动调整预览宽度"
          help="根据剩余空间分配对话与文档宽度。手机上使用全屏预览。"
          value={!s.panelWidth}
          change={(v) => setPrefs({ panelWidth: v ? 0 : 540 })}
        />
        {!!s.panelWidth && (
          <Row title="预览面板宽度">
            <Slider
              label="预览面板宽度"
              value={s.panelWidth}
              min={348}
              max={1120}
              unit=" px"
              change={(panelWidth) => setPrefs({ panelWidth })}
            />
          </Row>
        )}
        <Row title="默认文件缩放" help="应用于之后打开的文档、图片和表格。">
          <Picker
            label="默认文件缩放"
            value={String(s.defaultFileZoom)}
            items={[75, 90, 100, 110, 125, 150].map((n) => [String(n), n + "%"])}
            onChange={(v) => setPrefs({ defaultFileZoom: Number(v) })}
          />
        </Row>
        <SwitchRow
          title="以浅色查看文档"
          help="深色主题中也使用白色纸张。"
          value={s.lightDocs}
          change={(lightDocs) => setPrefs({ lightDocs })}
        />
      </Section>

      <Section title="连接与性能" icon={Globe}>
        <Row title="工作台服务" help="测量浏览器与站点的往返时间，不调用模型。">
          <ConnectionCheck />
        </Row>
        <SwitchRow
          title="显示性能延迟指标"
          help="在消息详情显示首字耗时和平均每秒输出量。首字耗时包含网络、思考与技能等待时间。"
          value={s.showLatencyDetails}
          change={(showLatencyDetails) => setPrefs({ showLatencyDetails })}
        />
      </Section>

      <Section title="工具与诊断" icon={Cpu}>
        <RecordRow
          title="运行环境"
          icon={Monitor}
          description={
            models.length + " 个模型可用 · " + (shared ? "已连接站点账号库" : "独立工作台")
          }
        >
          <button className="btn sm" aria-expanded={visible} onClick={() => inspect(!visible)}>
            {visible ? "收起" : "查看信息"}
            <ChevronDown size={13} />
          </button>
        </RecordRow>
        {visible && (
          <div className="env-details">
            <pre>{diagnostics()}</pre>
            <button className="plain-btn row" onClick={() => copy(diagnostics())}>
              <ClipboardList size={14} />
              复制环境信息
            </button>
          </div>
        )}
        <Row title="存储与重置">
          <Jump onClick={() => openSettings("storage")}>数据管理</Jump>
        </Row>
      </Section>
    </>
  );
}

export function Labs() {
  const s = useSettings();
  return (
    <>
      <Section
        title="对话实验"
        icon={Sparkles}
        description="在工作台试用下列功能。开关即时生效，可随时恢复。"
        aside={<BadgeText tone="blue">Beta</BadgeText>}
      >
        <SwitchRow
          title="划词就地追问"
          help="选中文字后，在原段落旁打开提问框，保留输入框里的草稿。"
          value={s.inlineAsk}
          change={(inlineAsk) => setPrefs({ inlineAsk, selectionBar: inlineAsk || s.selectionBar })}
        />
        <SwitchRow
          title="输入补全"
          help="输入与历史提问相同的开头，按 Tab 补全。"
          value={s.completion}
          change={(completion) => setPrefs({ completion })}
        />
        <SwitchRow
          title="推荐追问"
          help="在最近一条完整回复下方显示下一步建议。"
          value={s.nextPrompts}
          change={(nextPrompts) => setPrefs({ nextPrompts })}
        />
        <SwitchRow
          title="自动预览生成文件"
          help="回答完成后打开产出的第一个文件。不会替换你正在看的内容。"
          value={s.autoPreview}
          change={(autoPreview) => setPrefs({ autoPreview })}
        />
      </Section>

      <Section
        title="前沿工作流"
        icon={FlaskConical}
        aside={<BadgeText tone="warning">Alpha</BadgeText>}
      >
        <SwitchRow
          title="多模型并排对比"
          help="为同一条提问切换模型重新生成后，可并排查看回答并选择保留的版本。"
          value={s.multiModelCompare}
          change={(multiModelCompare) => setPrefs({ multiModelCompare })}
        />
        <SwitchRow
          title="代码分屏预览"
          help="在回答完成后，将网页和图表打开在右侧预览区。不会覆盖当前预览。"
          value={s.liveCanvasSplit}
          change={(liveCanvasSplit) => setPrefs({ liveCanvasSplit })}
        />
        <SwitchRow
          title="增强版命令面板"
          help="在全局搜索中支持直接切换模型、加载技能与调整设置项"
          value={s.commandPaletteV2}
          change={(commandPaletteV2) => setPrefs({ commandPaletteV2 })}
        />
      </Section>

      <Section title="开发者预览" icon={CodeXml} aside={<BadgeText>预览版</BadgeText>}>
        <SwitchRow
          title="显示工具标识"
          help="在调用记录中查看技能类型和调用参数。"
          value={s.toolDebug}
          change={(toolDebug) => setPrefs({ toolDebug })}
        />
        <RecordRow
          title="查看工具调用"
          icon={CodeXml}
          description="从联网调研或图表提问开始，发送后可查看调用过程。"
        >
          <button
            className="btn sm"
            onClick={() => {
              leaveStudio();
              ui.show({ type: "examples" });
            }}
          >
            打开示例
          </button>
        </RecordRow>
      </Section>
    </>
  );
}

const changes = [
  ["管理员渠道中心", "配置接口地址、备用密钥和发布的模型，直接检测连接。"],
  ["多助理话题", "在侧栏切换助理，或用 @ 指定一条消息的回复者。"],
  ["文件预览", "在对话旁切换文件标签，保留滚动位置和未保存的编辑。"],
  ["就地追问", "选中原文，直接提问或收集多段引用。"],
];
export function About() {
  const [open, toggle] = useState(true);
  return (
    <>
      <div className="about-hero">
        <div className="row spread" style={{ flexWrap: "wrap", gap: 14 }}>
          <div className="row" style={{ gap: 12 }}>
            <Brand size={40} />
            <BadgeText tone="blue">v{version}</BadgeText>
          </div>
          <ConnectionCheck />
        </div>
        <p className="about-copy" style={{ marginTop: 14, marginBottom: 0 }}>
          一个可以与多位助理对话、查看资料和处理文件的个人 AI 工作台。
        </p>
      </div>

      <Section title="版本记录" icon={Info}>
        <Row title="当前构建">
          <button className="plain-btn row" aria-expanded={open} onClick={() => toggle(!open)}>
            v{version}
            <ChevronDown size={14} />
          </button>
        </Row>
        {open && (
          <div className="about-updates">
            {changes.map(([title, text]) => (
              <div key={title}>
                <Check size={14} />
                <span>
                  <b>{title}</b>
                  {text}
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>
      <Section title="使用指南" icon={Compass}>
        <RecordRow title="快捷提问" icon={Compass} description="从联网检索、数据图表到工具确认">
          <Jump
            onClick={() => {
              leaveStudio();
              ui.show({ type: "examples" });
            }}
          >
            快捷提问
          </Jump>
        </RecordRow>
        <RecordRow title="键盘操作" icon={Keyboard} description="查看和调整常用的按键组合">
          <Jump onClick={() => openSettings("shortcuts")}>快捷键</Jump>
        </RecordRow>
        <RecordRow title="抢先体验" icon={Sparkles} description="查看工作台的实验功能">
          <Jump onClick={() => openSettings("labs")}>实验功能</Jump>
        </RecordRow>
      </Section>
      <Section title="资源与许可" icon={CodeXml}>
        <Row
          title="开源依赖"
          help="React、Vite、Radix UI、Lucide、Shiki、Mermaid、Fastify 等开源项目。"
        >
          <a
            className="link"
            href="/media/CREDITS.md"
            download="MarkAI-资源说明.md"
            target="_blank"
            rel="noreferrer"
          >
            查看资源说明
          </a>
        </Row>
        <Row title="工作台数据" help="偏好、附件和对话按账号保存，可在数据管理中检查空间使用情况。">
          <Jump onClick={() => openSettings("storage")}>管理数据</Jump>
        </Row>
      </Section>
    </>
  );
}
