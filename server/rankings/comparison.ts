import {
  indices,
  indexAxes,
  capabilityAxes,
  efficiencyAxes,
  smallerIsBetter,
  unitFor,
  type Metric,
} from "../../shared/evaluations";
import type { Evaluation } from "./catalog";
import { figure, empty, format, round, short, fit, type Query } from "./figure";
import { frontier, ranked } from "./rank";

export function radar(models: Evaluation[], q: Query) {
  const { width, label, colors, add, edge, dot, done, muted, line } = figure(q);
  const rows = [...new Set(q.ids.split(","))]
    .flatMap((id) => models.find((m) => m.id === id) ?? [])
    .slice(0, 4);
  if (rows.length < 2) return empty("请选择至少两个不同的模型。");
  const common = (key: Metric) => rows.every((m) => m.scores[key] != null);
  const axes = [...indexAxes, ...capabilityAxes].filter(common);
  if (axes.length < 3) axes.push(...efficiencyAxes.filter(common));
  if (axes.length < 3) return empty("共同指标不足三项，请更换一个对比型号。");
  const cx = width / 2,
    r = Math.min(width > 640 ? 178 : 145, cx - 59),
    cy = r + 32;
  const point = (i: number, v: number) => {
    const angle = (2 * Math.PI * i) / axes.length;
    return [round(cx + Math.sin(angle) * r * v), round(cy - Math.cos(angle) * r * v)] as const;
  };
  const polygon = (scores: number[], color: string, fill = false) => {
    const points = scores.map((score, i) => point(i, score).join(",")).join(" ");
    add(
      `<polygon points="${points}" stroke="${color}" stroke-width="${fill ? 2 : 1}" fill="${fill ? color : "none"}" fill-opacity=".09"/>`,
    );
  };
  for (let i = 1; i <= 5; i++)
    polygon(
      axes.map(() => i / 5),
      line,
    );
  const populations = axes.map((key) => models.flatMap((m) => m.scores[key] ?? []));
  axes.forEach((key, i) => {
    const [x, y] = point(i, 1 + 10 / r);
    edge(cx, cy, ...point(i, 1));
    const title = key === "answer" ? "回答延迟" : key === "price" ? "综合价格" : indices[key];
    const anchor = Math.abs(x - cx) < 7 ? "middle" : x < cx ? "end" : "start";
    label(
      title,
      x,
      y + (anchor === "middle" ? (y < cy ? -4 : 13) : 4),
      muted,
      width < 390 ? 11 : 12,
      anchor,
    );
  });
  rows.forEach((m, j) => {
    // Percentiles handle unlike units. Ties use the midpoint of the tied population.
    const values = axes.map((key, i) => {
      const v = m.scores[key]!,
        p = populations[i];
      return (
        p.reduce((s, n) => s + (n === v ? 0.5 : Number(smallerIsBetter(key) ? n > v : n < v)), 0) /
        p.length
      );
    });
    polygon(values, colors[j], true);
    values.forEach((v, i) => dot(...point(i, v), 2.6, colors[j]));
  });
  return done(
    cy * 2,
    rows.map((m) => m.name).join("、") + " 的 " + axes.length + " 个共同指标",
    axes.length,
  );
}

export function scatter(models: Evaluation[], q: Query) {
  const key = q.metric === "latency" || q.metric === "price" ? q.metric : "speed";
  const points = ranked(
    models.filter((m) => m.scores[key] != null),
    "intelligence",
    q,
  ).map(({ model, value }) => ({ x: model.scores[key]!, y: value, model }));
  if (!points.length) return empty("没有同时具备" + indices[key] + "和综合智能数据的模型。");
  const { width, label, color, line, text, edge, dot, add, muted, done, target, surface } =
    figure(q);
  const left = 33,
    right = width - 22,
    height = width < 375 ? 220 : 292,
    bottom = height + 32;
  const yMax = Math.max(4, Math.ceil(Math.max(...points.map((p) => p.y)) / 20) * 20);
  const ceiling = Math.max(1, Math.max(...points.map((p) => p.x)));
  const log = key === "price" && ceiling > 1;
  const scale = log ? (n: number) => Math.log10(n + 1) : (n: number) => n;
  const xMax = log ? Math.ceil(scale(ceiling)) : Math.ceil(ceiling / 4) * 4;
  const px = (x: number) => round(left + ((right - left) * scale(x)) / xMax);
  const py = (y: number) => round(bottom - (height * y) / yMax);
  for (let i = 0; i <= 4; i++) {
    const y = (yMax * i) / 4;
    edge(left, py(y), right, py(y));
    label(format(y), left - 6, py(y) + 4, muted, 11, "end");
  }
  const steps = log ? xMax : 4;
  for (let i = 0; i <= steps; i++) {
    const x = log ? 10 ** i - 1 : (xMax * i) / steps;
    edge(px(x), bottom - height, px(x), bottom);
    label(format(x), px(x), bottom + 19, muted, 11, "middle");
  }
  label("综合智能", left, 14, muted, 11);
  label(
    indices[key] + " · " + unitFor(key) + (log ? "（对数轴，价格 + 1）" : ""),
    width - 4,
    bottom + 43,
    muted,
    11,
    "end",
  );
  const best = frontier(points, smallerIsBetter(key));
  for (const p of points) {
    dot(px(p.x), py(p.y), 3.8, color(p.model.vendor), 0.58);
  }
  const path = best.map((p) => px(p.x) + "," + py(p.y)).join(" ");
  add(`<polyline points="${path}" fill="none" stroke="${muted}" stroke-width="1.5"/>`);
  // Reserve each label's vertical band, so two nearby frontier points can't
  // overwrite one another. Every frontier point keeps a usable hit area.
  const lines: number[] = [];
  for (const p of best.slice().reverse()) {
    const x = px(p.x),
      y = py(p.y);
    dot(x, y, 6, surface);
    dot(x, y, 4.6, color(p.model.vendor));
    target(p.model, x - 10, y - 10, 20, 20);
    if (lines.some((row) => Math.abs(y - row) < 19)) continue;
    const end = x > width * 0.58;
    const room = Math.min(168, end ? x - left - 11 : right - x - 10);
    if (room < 55) continue;
    add(`<g paint-order="stroke" stroke="${surface}" stroke-width="3" stroke-linejoin="round">`);
    label(
      fit(short(p.model.name), room, 11),
      x + (end ? -9 : 9),
      y + 3,
      text,
      11,
      end ? "end" : "start",
      550,
    );
    add("</g>");
    lines.push(y);
  }
  edge(left, bottom, right, bottom, line);
  return done(
    bottom + 48,
    "综合智能领先 · " +
      short(points[0].model.name) +
      "，共 " +
      best.length +
      " 个模型位于效率前沿。",
    points.length,
  );
}
