import { useGeneration } from "@/stores/generation";
import { useMemo, lazy, Suspense, useState } from "react";
import {
  Calculator,
  ChartColumn,
  ChartLine,
  Check,
  Copy,
  Maximize2,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { IconButton } from "@/components/ui/Controls";
import type { ChartSpec } from "@/lib/types";
import { ui } from "@/stores/ui";
import { copy } from "@/lib/actions";

import type { EChartsOption } from "echarts";
const ChartCanvas = lazy(() => import("./ChartCanvas"));
type Mode = "line" | "bars" | "table";
const chartModes: [Mode, string, LucideIcon][] = [
  ["line", "折线图", ChartLine],
  ["bars", "柱状图", ChartColumn],
  ["table", "数据表", Table2],
];

export function Chart({ chart, panel = false }: { chart: ChartSpec; panel?: boolean }) {
  const preferred = useGeneration((s) => s.customTools.chart);
  const [mode, setMode] = useState<Mode>(
    () => chartModes.find(([, name]) => name === preferred)?.[0] ?? "line",
  );
  const option = useMemo<EChartsOption>(
    () => ({
      grid: {
        left: 16,
        right: 22,
        top: 40,
        bottom: chart.labels.length > 20 ? 85 : 52,
        outerBoundsMode: "same",
        outerBoundsContain: "all",
      },
      xAxis: {
        type: "category",
        data: chart.labels,
        axisLabel: { hideOverlap: true, width: 80, overflow: "truncate" },
      },
      yAxis: { type: "value", name: chart.unit },
      legend: { type: "scroll", bottom: 4 },
      tooltip: { trigger: "axis", confine: true, renderMode: "richText" },
      dataZoom:
        chart.labels.length > 20
          ? [{ type: "slider", startValue: 0, endValue: 19, height: 14, bottom: 40 }]
          : [],
      series: chart.series.map((s, i) => ({
        name: s.name || "系列 " + (i + 1),
        data: s.values,
        type: mode === "bars" ? "bar" : "line",
        barMaxWidth: 46,
        showSymbol: chart.labels.length <= 50,
      })),
    }),
    [mode, chart],
  );
  const table = (
    <div className="sheet-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>类别</th>
            {chart.series.map((s) => (
              <th key={s.name}>
                {s.name}
                {chart.unit ? "（" + chart.unit + "）" : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.labels.map((m, i) => (
            <tr key={i}>
              <td>{m}</td>
              {chart.series.map((s) => (
                <td key={s.name}>{s.values[i]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <section className="chart-block">
      <div className="row chart-title">
        <strong className="flex-one truncate">{chart.title}</strong>
        {chartModes.map(([id, name, icon]) => (
          <IconButton
            key={id}
            icon={icon}
            label={name}
            aria-pressed={mode === id}
            size={15}
            active={mode === id}
            onClick={() => setMode(id)}
          />
        ))}
        {!panel && (
          <IconButton
            label="展开图表"
            size={15}
            icon={Maximize2}
            onClick={() => ui.panel({ type: "chart", chart })}
          />
        )}
      </div>
      {mode === "table" ? (
        table
      ) : (
        <Suspense fallback={<div className="interactive-chart" />}>
          <ChartCanvas option={option} />
        </Suspense>
      )}
    </section>
  );
}
export function Calculation({ expression, result: raw }: { expression: string; result: string }) {
  const digits = useGeneration((s) => Number(s.customTools.calculator?.[0]) || 0);
  const number = raw.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(.*)$/i);
  const result =
    digits && number && Number.isFinite(Number(number[1]))
      ? Number(number[1]).toFixed(digits) + number[2]
      : raw;
  const [copied, setCopied] = useState(false);
  return (
    <div className="calculation">
      <Calculator size={15} />
      <span>
        {expression} = <strong>{result}</strong>
      </span>
      <IconButton
        icon={copied ? Check : Copy}
        label="复制算式"
        size={14}
        onClick={() => {
          void copy(expression + " = " + result);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
      />
    </div>
  );
}
