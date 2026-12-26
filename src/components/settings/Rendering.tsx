import type { EChartsOption } from "echarts";
import { ECHARTS_THEME_PALETTES as palettes } from "@/lib/visualization/echarts-theme-palettes";
import ChartCanvas from "../chat/ChartCanvas";
import { CodeXml, Workflow, ChartColumn } from "lucide-react";
import { useState } from "react";
import { useMatch } from "@/hooks/useViewport";
import { codeThemes, prettyName } from "@/lib/renderThemes";
import { diagramNames } from "@/lib/diagram";
import { ThemeSelect } from "./ThemeSelect";
import { Section, Slider } from "@/components/studio/Elements";
import { Row, SwitchRow } from "./Rows";
import { Picker, Segments } from "@/components/ui/Controls";
import CodeBlock from "@/components/chat/CodeBlock";
import DiagramBlock from "@/components/chat/DiagramBlock";
import { useSettings, setPrefs } from "@/stores/settings";

const common = { id: "standard", name: "跟随外观" };
const codeOptions = [common, ...codeThemes];
const diagramOptions = [
  { id: "normal", name: "跟随外观" },
  ...diagramNames.map((id) => ({
    id,
    name: prettyName(id),
    dark: !id.includes("light") && !id.endsWith("latte"),
  })),
  ...codeThemes.filter((t) => !diagramNames.includes(t.id)),
];
const chartOptions = [
  { id: "auto", name: "跟随外观" },
  ...Object.entries(palettes).map(([id, colors]) => ({
    id,
    name: prettyName(id),
    dark: id.startsWith("dark"),
    colors,
  })),
];
const chartExample: EChartsOption = {
  tooltip: { trigger: "axis", confine: true, renderMode: "richText" },
  legend: { bottom: 4 },
  grid: {
    left: 12,
    top: 20,
    right: 14,
    bottom: 48,
    outerBoundsMode: "same",
    outerBoundsContain: "all",
  },
  xAxis: { type: "category", data: ["1 月", "2 月", "3 月", "4 月", "5 月", "6 月"] },
  yAxis: { type: "value" },
  series: [
    {
      name: "阅读",
      data: [21, 35, 26, 36, 45, 51],
      type: "bar",
      barMaxWidth: 28,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    },
    {
      name: "写作",
      data: [16, 24, 21, 28, 30, 38],
      type: "bar",
      barMaxWidth: 28,
      itemStyle: { borderRadius: [4, 4, 0, 0] },
    },
    { name: "编程", data: [25, 42, 37, 46, 51, 62], type: "line", smooth: true },
  ],
};
const snippets = {
  typescript:
    'interface Message { author: string; text: string }\n\nconst greet = (name: string): Message => ({\n  author: "MarkAI",\n  text: `你好，${name}！`\n});',
  python:
    'from datetime import date\n\ndef greet(name: str) -> str:\n    today = date.today()\n    return f"你好，{name}！今天是 {today:%m 月 %d 日}。"',
  sql: "SELECT name, COUNT(*) AS messages\nFROM conversations\nWHERE archived = false\nGROUP BY name\nORDER BY messages DESC;",
};
const compactSnippets: typeof snippets = {
  typescript: 'type User = {\n  name: string;\n};\n\nconst me: User = {\n  name: "Mark",\n};',
  python: 'def greet(name: str):\n    return f"你好，{name}"\n\nprint(greet("Mark"))',
  sql: "SELECT author,\n  COUNT(*) AS replies\nFROM messages\nGROUP BY author\nORDER BY replies DESC;",
};
const charts = {
  flow: "flowchart LR\n  A([提问]) --> B{需要检索？}\n  B -->|是| C[查阅资料]\n  B -->|否| D[整理回答]\n  C --> D\n  D --> E([回复])",
  sequence:
    "sequenceDiagram\n  participant U as 用户\n  participant A as 助理\n  participant W as 网页检索\n  U->>A: 提问\n  A->>W: 查找相关网页\n  W-->>A: 返回来源\n  A-->>U: 整理回答",
  state:
    "stateDiagram-v2\n  [*] --> 草稿\n  草稿 --> 发送\n  发送 --> 回复\n  发送 --> 取消\n  取消 --> 草稿\n  回复 --> [*]",
};
export default function Rendering() {
  const s = useSettings();
  const [lang, setLang] = useState<keyof typeof snippets>("typescript");
  const samples = useMatch("(max-width: 570px)") ? compactSnippets : snippets;
  const [mode, setMode] = useState<keyof typeof charts>("flow");
  const [chartTheme, previewChart] = useState<string>();
  const [codeTheme, previewCode] = useState<string>();
  const [diagramTheme, previewDiagram] = useState<string>();
  return (
    <>
      <Section
        title="代码高亮"
        icon={CodeXml}
        tone="blue"
        aside={
          <ThemeSelect
            kind="code"
            title="代码高亮主题"
            items={codeOptions}
            value={s.codeTheme}
            change={(codeTheme) => setPrefs({ codeTheme })}
            preview={previewCode}
          />
        }
      >
        <div className="preview-format row spread">
          <Segments
            label="示例语言"
            items={[
              ["typescript", "TypeScript"],
              ["python", "Python"],
              ["sql", "SQL"],
            ]}
            value={lang}
            onChange={setLang}
          />
          <span className="caption">{codeTheme ? prettyName(codeTheme) : "预览"}</span>
        </div>
        <CodeBlock theme={codeTheme} language={lang} text={samples[lang]} compact />
        <Row title="代码字号">
          <Slider
            label="代码字号"
            value={s.codeSize}
            min={11}
            max={20}
            unit=" px"
            change={(codeSize) => setPrefs({ codeSize })}
          />
        </Row>
        <SwitchRow
          title="显示代码行号"
          value={s.codeLines}
          change={(codeLines) => setPrefs({ codeLines })}
        />
        <SwitchRow
          title="代码自动换行"
          value={s.codeWrap}
          change={(codeWrap) => setPrefs({ codeWrap })}
        />
        <SwitchRow
          title="在代码块底部显示复制按钮"
          value={s.codeCopy === "always"}
          change={(v) => setPrefs({ codeCopy: v ? "always" : "toolbar" })}
        />
        <Row title="代码自动折叠">
          <Picker
            label="代码自动折叠"
            value={String(s.codeAutoFold)}
            items={[
              ["0", "不折叠"],
              ["40", "超过 40 行"],
              ["60", "超过 60 行"],
              ["100", "超过 100 行"],
            ]}
            onChange={(n) => setPrefs({ codeAutoFold: Number(n) })}
          />
        </Row>
      </Section>
      <Section
        title="流程图"
        icon={Workflow}
        tone="violet"
        aside={
          <ThemeSelect
            kind="diagram"
            title="流程图主题"
            value={s.diagramTheme}
            items={diagramOptions}
            change={(diagramTheme) => setPrefs({ diagramTheme })}
            preview={previewDiagram}
          />
        }
      >
        <div className="preview-format row spread">
          <Segments
            label="示例图表"
            items={[
              ["flow", "流程图"],
              ["sequence", "时序图"],
              ["state", "状态图"],
            ]}
            value={mode}
            onChange={setMode}
          />
          <span className="caption">{diagramTheme ? prettyName(diagramTheme) : "预览"}</span>
        </div>
        <DiagramBlock text={charts[mode]} theme={diagramTheme} />
      </Section>
      <Section
        title="数据图表"
        icon={ChartColumn}
        tone="emerald"
        aside={
          <ThemeSelect
            kind="chart"
            title="图表配色"
            value={s.chartPalette}
            items={chartOptions}
            preview={previewChart}
            change={(chartPalette) => setPrefs({ chartPalette })}
          />
        }
      >
        <div className="preview-format row spread">
          <span className="caption">ECharts · 配色预览</span>
          <span className="caption">
            {chartTheme ? prettyName(chartTheme) : "点击图例切换系列"}
          </span>
        </div>
        <div className="chart-palette">
          <ChartCanvas option={chartExample} palette={chartTheme} />
        </div>
      </Section>
    </>
  );
}
