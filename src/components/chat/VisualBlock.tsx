import { useState, lazy, Suspense, useMemo } from "react";
import type { ECharts } from "echarts";
import { ChartNoAxesCombined, Code2, Copy, Download, ListTree, PanelRightOpen } from "lucide-react";
import { useView, ui } from "@/stores/ui";
import { copy } from "@/lib/actions";
import { parseEChartsOption } from "@/lib/visualization/echarts-option";
import { IconButton } from "../ui/Controls";
import CodeBlock from "./CodeBlock";
import ChartCanvas from "./ChartCanvas";
import DiagramBlock from "./DiagramBlock";

const MindMap = lazy(() => import("./MindMap"));
export function downloadChart(chart: ECharts, title: string) {
  if (chart.isDisposed()) return;
  const link = document.createElement("a");
  link.download = title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 96) + ".png";
  link.href = chart.getDataURL({
    pixelRatio: 2,
    backgroundColor: document.documentElement.dataset.theme === "dark" ? "#191919" : "#ffffff",
  });
  link.click();
}
export default function VisualBlock({
  text,
  language,
  panel = false,
}: {
  text: string;
  language: string;
  panel?: boolean;
}) {
  const result = useMemo(
    () => (language === "echarts" ? parseEChartsOption(text) : null),
    [text, language],
  );
  const [source, toggle] = useState(false);
  const [chart, ready] = useState<ECharts>();
  const modal = useView((s) => s.modal);
  if (language === "mermaid") return <DiagramBlock text={text} />;
  const Icon = result ? ChartNoAxesCombined : ListTree;
  const title = result
    ? result.ok && result.title !== "数据图表"
      ? result.title
      : "ECharts"
    : "思维导图";
  const problem = result && !result.ok ? result.error : "";
  return (
    <div className="diagram-block visualize">
      <div className="code-head">
        <Icon size={15} />
        <b className="flex-one truncate">{title}</b>
        {!problem && (
          <IconButton
            label={source ? "显示图表" : "查看图表源码"}
            icon={source ? Icon : Code2}
            onClick={() => toggle(!source)}
            size={15}
          />
        )}
        <IconButton label="复制图表源码" icon={Copy} size={15} onClick={() => copy(text)} />
        {chart && (
          <IconButton
            label="下载图表 PNG"
            icon={Download}
            size={15}
            onClick={() => downloadChart(chart, title)}
          />
        )}
        {!panel && !modal && (
          <IconButton
            label="在侧栏预览"
            icon={PanelRightOpen}
            size={15}
            onClick={() => ui.panel({ type: "visual", language, text })}
          />
        )}
      </div>
      {problem && <p className="caption">{problem}</p>}
      {source || problem ? (
        <CodeBlock compact language={language} text={text} />
      ) : result?.ok ? (
        <ChartCanvas option={result.option} ready={ready} />
      ) : (
        <Suspense fallback={<div className="viz-status">正在绘制脑图…</div>}>
          <MindMap text={text} />
        </Suspense>
      )}
    </div>
  );
}
