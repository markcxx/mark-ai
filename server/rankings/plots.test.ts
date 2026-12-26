import { describe, expect, it } from "vitest";
import { plotTypes } from "../../shared/evaluations";
import { download, type Evaluation, type Snapshot } from "./catalog";
import { options, renderChart } from "./plots";
import { family } from "../../shared/evaluation-family";
import { frontier, ranked } from "./rank";

const scope = { vendor: "", query: "", merge: true };
const models: Evaluation[] = [
  {
    id: "a",
    name: "Alpha 1 (Max, Default Fallback)",
    vendor: "OpenAI",
    scores: { intelligence: 51, engineering: 70, legal: 43, price: 3, speed: 72, latency: 0.9 },
  },
  {
    id: "b",
    name: "Alpha 1 (Low)",
    vendor: "OpenAI",
    scores: { intelligence: 42, engineering: 33, legal: 11, price: 1, speed: 123, latency: 0.2 },
  },
  {
    id: "c",
    name: "Alpha 1 (Max)",
    vendor: "Google",
    scores: { intelligence: 51, engineering: 65, legal: 42, speed: 68, price: 0, latency: 1 },
  },
  {
    id: "d",
    name: 'Beta <v2> & "test"',
    vendor: "Other",
    scores: { intelligence: 48, engineering: 41, legal: 35, speed: 70, price: 1.5, latency: 0.4 },
  },
  {
    id: "e",
    name: "Alpha 1 (June, Max)",
    vendor: "OpenAI",
    scores: { intelligence: 31, engineering: 42, speed: 9, latency: 1.8 },
  },
];
const snapshot: Snapshot = { date: 0, version: "test", models };

describe("评测分组与筛选", () => {
  it("仅归并同厂商同版本的推理档位。各项取该指标最优值，筛选保留并列后的总榜名次", () => {
    expect(family("Model (October, High)")).toBe("Model (October)");
    expect(family("Model (Flash)")).toBe("Model (Flash)");
    expect(family("Model (Non-reasoning)")).toBe("Model");
    expect(ranked(models, "intelligence", scope).map((r) => r.rank)).toEqual([1, 1, 3, 4]);
    expect(ranked(models, "intelligence", { ...scope, merge: false })).toHaveLength(5);
    expect(ranked(models, "latency", scope)[0].model.id).toBe("b");
    expect(ranked(models, "price", scope).map((r) => r.model.id)).toEqual(["c", "b", "d"]);
    expect(
      ranked(models, "intelligence", { ...scope, vendor: "Other", query: "bEtA" })[0].rank,
    ).toBe(3);
  });
  it("快和便宜的优先方向相反，横坐标相同时只连接得分最高的点", () => {
    const samples = [
      { x: 2, y: 4 },
      { x: 1, y: 5 },
      { x: 2, y: 7 },
      { x: 3, y: 6 },
    ];
    expect(frontier(samples, false)).toEqual([samples[3], samples[2]]);
    expect(frontier(samples, true)).toEqual([samples[1], samples[2]]);
  });
  it("缺少一侧报价时不推断免费。双侧齐备才按输入输出 3 比 1 汇总", async () => {
    const data = await download("test", async () =>
      Response.json({
        intelligence_index_version: "v",
        data: models.slice(0, 3).map(({ id, name }, i) => ({
          id,
          name,
          slug: id,
          evaluations: { artificial_analysis_intelligence_index: 4 },
          pricing: { price_1m_input_tokens: i, price_1m_output_tokens: [0, 5, null][i] },
        })),
        pagination: { page: 1, total: 3, has_more: false },
      }),
    );
    expect(data.models.map((m) => m.scores.price)).toEqual([0, 2, undefined]);
  });
});

describe("展示图表", () => {
  it.each(plotTypes)("%s 渲染亮暗两种图表，保留署名且交互坐标不越界", (plot) => {
    for (const width of [270, 1040]) {
      const q = options.parse({
        plot,
        width,
        dark: width < 300 ? "1" : undefined,
        ids: "a,b,c,d,e",
        metric: plot === "scatter" ? "price" : "intelligence",
      });
      const result = renderChart(snapshot, q);
      const svg = Buffer.from(result.image!.split(",")[1], "base64").toString("utf8");
      expect(svg).toContain("data:image/png;base64,");
      expect(svg).not.toMatch(/NaN|Infinity|<v2>|undefined/);
      expect(JSON.stringify(result)).not.toMatch(/"scores"|"value"/);
      for (const t of result.targets ?? []) {
        expect(Math.min(t.x, t.y, t.w, t.h)).toBeGreaterThanOrEqual(0);
        expect(Math.max(t.x + t.w, t.y + t.h)).toBeLessThanOrEqual(1.0001);
      }
    }
  });
  it("不把空指标当成零分，也不使用不足三个共同指标的雷达图", () => {
    expect(renderChart(snapshot, options.parse({ metric: "coding" })).image).toBeUndefined();
    const sparse = { ...snapshot, models: [models[0], { ...models[2], scores: { latency: 1 } }] };
    expect(renderChart(sparse, options.parse({ plot: "radar", ids: "a,a,c" })).summary).toMatch(
      /不足/,
    );
    expect(renderChart(snapshot, options.parse({ plot: "scatter", vendor: "missing" })).total).toBe(
      0,
    );
  });
});
