import type { ECharts, EChartsOption } from "echarts";
import { useEffect, useRef, useState } from "react";
import { useSettings } from "@/stores/settings";
import { useMatch } from "@/hooks/useViewport";
import { layoutEChartsOption } from "@/lib/visualization/echarts-layout";
import { ensureEChartsExtensions, needsEChartsGL } from "@/lib/visualization/echarts-gl";
import { ECHARTS_THEME_PALETTES as schemes } from "@/lib/visualization/echarts-theme-palettes";

export default function ChartCanvas({
  option,
  palette,
  ready,
}: {
  option: EChartsOption;
  palette?: string;
  ready?: (chart?: ECharts) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const theme = useSettings((s) => s.theme),
    system = useMatch("(prefers-color-scheme:dark)");
  const dark = theme === "dark" || (theme === "system" && system);
  const reduce = useSettings((s) => s.reducedMotion);
  const pref = useSettings((s) => s.chartPalette);
  const key = palette ?? pref;
  const [state, change] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const el = node.current!;
    let active = true,
      chart: ECharts | undefined;
    let observer: ResizeObserver | undefined;
    async function render() {
      const echarts = await import("echarts");
      if (!active) return;
      await ensureEChartsExtensions(option);
      if (!active) return;
      const canvas = needsEChartsGL(option);
      if (canvas && !document.createElement("canvas").getContext("webgl2")) throw Error("WebGL");
      const base = Object.hasOwn(schemes, key) ? { ...option, color: [...schemes[key]] } : option;
      const draw = () => {
        if (!active || !el.clientWidth || !el.clientHeight) return;
        try {
          if (!chart) {
            chart = echarts.init(el, dark ? "dark" : undefined, { renderer: "canvas" });
          } else chart.resize({ animation: { duration: 0 } });
          const layout = layoutEChartsOption(base, el.clientWidth, el.clientHeight);
          chart.setOption({
            ...layout,
            backgroundColor: "transparent",
            animation: !reduce && layout.animation !== false,
            animationDuration: 220,
            animationDurationUpdate: 160,
          });
          change("ready");
          ready?.(chart);
        } catch {
          change("error");
        }
      };
      observer = new ResizeObserver(draw);
      observer.observe(el);
    }
    change("loading");
    void render().catch(() => {
      if (active) change("error");
    });
    return () => {
      active = false;
      observer?.disconnect();
      chart?.dispose();
      ready?.();
    };
  }, [option, dark, key, reduce, ready]);
  return (
    <div className="interactive-chart">
      <div ref={node} className="chart-canvas" />
      {state !== "ready" && (
        <div role="status" className="viz-status">
          {state === "error" ? "图表无法显示，请检查数据格式和浏览器图形支持。" : "正在载入图表…"}
        </div>
      )}
    </div>
  );
}
