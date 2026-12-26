import { lazy, Suspense, useMemo } from "react";
import { ArrowUpRight } from "lucide-react";
import { Chart, Calculation } from "@/components/chat/Artifacts";
import { openSettings } from "@/stores/studio";
import { useRuntime } from "@/stores/runtime";
import { useSettings } from "@/stores/settings";
import { calendarDay, localDate } from "@/lib/calendar";
import type { ToolId } from "@/lib/types";
const Diagram = lazy(() => import("@/components/chat/DiagramBlock"));
const MapView = lazy(() => import("@/components/chat/MindMap"));

function RecentUsage({ style }: { style: string }) {
  const zone = useSettings((s) => s.timezone),
    usage = useRuntime((s) => s.usage);
  const chart = useMemo(() => {
    const day = calendarDay(Date.now(), zone);
    const labels = Array.from({ length: 7 }, (_, i) =>
      localDate((day - 6 + i) * 86400000, "UTC", { month: "numeric", day: "numeric" }),
    );
    const total = labels.map(() => 0);
    for (const row of usage) {
      const i = calendarDay(row.time, zone) - day + 6;
      if (i >= 0 && i < 7) total[i]++;
    }
    return {
      title: "最近 7 天的模型调用",
      labels,
      unit: "次",
      series: [{ name: "请求", values: total }],
    };
  }, [zone, usage]);
  return <Chart key={style} panel chart={chart} />;
}

export function SkillPreview({ id, style }: { id: ToolId; style: string }) {
  if (!["calculator", "chart", "diagram", "mindmap"].includes(id)) return null;
  const map = "# 对话技能\n- 内容创作\n- 数据分析\n- 效率工具";
  const detailed =
    "# 对话技能\n- 内容创作\n  - 写作润色\n  - 图片生成\n- 数据分析\n  - 数据可视化\n  - 思维导图\n- 效率工具\n  - 联网搜索\n  - 计算器";
  const result =
    id === "calculator" ? (
      <Calculation expression="1 ÷ 7" result={String(1 / 7)} />
    ) : id === "chart" ? (
      <RecentUsage style={style} />
    ) : id === "diagram" ? (
      <Diagram
        text={
          "flowchart " +
          (style === "垂直" ? "TD" : "LR") +
          "\nA([提问]) --> B{需要检索}\nB -->|是| C[联网搜索]\nC --> D([回复])\nB -->|否| D"
        }
      />
    ) : (
      <MapView text={style === "精简" ? map : detailed} />
    );
  return (
    <div className="skill-preview">
      <div className="row spread">
        <b>效果预览</b>
        {(id === "diagram" || id === "chart") && (
          <button className="plain-btn" onClick={() => openSettings("rendering")}>
            设置图表主题
            <ArrowUpRight size={14} />
          </button>
        )}
      </div>
      <Suspense fallback={<div className="skill-preview-loading" />}>{result}</Suspense>
    </div>
  );
}
