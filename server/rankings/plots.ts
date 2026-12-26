import { readFileSync } from "node:fs";
import { z } from "zod";
import {
  indices,
  metricKeys,
  smallerIsBetter,
  type RankChart,
  type Metric,
} from "../../shared/evaluations";
import type { Evaluation, Snapshot } from "./catalog";

export const options = z.object({
  plot: z.enum(["bars", "radar", "scatter"]).default("bars"),
  metric: z.enum(metricKeys).default("intelligence"),
  vendor: z.string().max(100).default(""),
  query: z.string().trim().max(100).default(""),
  ids: z.string().max(512).default(""),
  page: z.coerce.number().int().min(1).max(9999).default(1),
  dark: z.literal("1").optional(),
  narrow: z.literal("1").optional(),
});
type Query = z.infer<typeof options>;
const logos = ["purple", "white"].map((color) =>
  readFileSync(new URL("./analysis-" + color + ".png", import.meta.url)).toString("base64"),
);
const xml = (s: string) =>
  s
    .replace(/\p{Cc}/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const truncate = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);
const rounded = (n: number) => Number(n.toFixed(2));
const format = (n: number) => String(rounded(n));
function plot({ dark, narrow }: Query) {
  const width = narrow ? 310 : 850;
  const text = dark ? "#eeeeee" : "#252629",
    muted = dark ? "#a6a7ab" : "#72757a";
  const line = dark ? "#35363a" : "#edeef1";
  const colors = dark ? ["#87adff", "#4dcdb3", "#ffad7c"] : ["#326ce6", "#0ca486", "#f18242"];
  const chunks: string[] = [];
  const add = (svg: string) => {
    chunks.push(svg);
  };
  const label = (
    name: string,
    x: number,
    y: number,
    fill = text,
    size = 13,
    anchor = "start",
    weight = 500,
  ) => {
    add(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" fill="' +
        fill +
        '" font-size="' +
        size +
        '" font-weight="' +
        weight +
        '" text-anchor="' +
        anchor +
        '">' +
        xml(name) +
        "</text>",
    );
  };
  const edge = (x: number, y: number, x2: number, y2: number, color = line) => {
    add(
      '<line x1="' +
        x +
        '" x2="' +
        x2 +
        '" y1="' +
        y +
        '" y2="' +
        y2 +
        '" stroke="' +
        color +
        '"/>',
    );
  };
  function done(height: number) {
    const logo = dark ? logos[1] : logos[0];
    add(
      '<image href="data:image/png;base64,' +
        logo +
        '" x="' +
        (width - 136) +
        '" y="' +
        (height + 14) +
        '" width="134" height="15"/>',
    );
    const chart =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      (height + 34) +
      '" viewBox="0 0 ' +
      width +
      " " +
      (height + 34) +
      '"><g font-family="system-ui, sans-serif" font-variant-numeric="tabular-nums">' +
      chunks.join("") +
      "</g></svg>";
    return "data:image/svg+xml;base64," + Buffer.from(chart).toString("base64");
  }
  return { width, colors, text, muted, line, add, label, edge, done };
}
function empty(summary: string): RankChart {
  return { total: 0, pages: 1, page: 1, summary };
}

function comparison(data: Snapshot, q: Query): RankChart {
  const { width, label, colors, add, edge, done, muted, line } = plot(q);
  const rows = [...new Set(q.ids.split(","))]
    .flatMap((id) => data.models.find((m) => m.id === id) ?? [])
    .slice(0, 3);
  if (rows.length < 2) return empty("请选择至少两个不同的模型。");
  const axes = metricKeys.filter((k) => rows.every((m) => m.scores[k] != null));
  if (axes.length < 3) return empty("共同指标不足三项，请更换一个对比型号。");
  const cx = width / 2,
    cy = q.narrow ? 144 : 178,
    r = q.narrow ? 96 : 142;
  const point = (i: number, v: number) => {
    const angle = (2 * Math.PI * i) / axes.length;
    return [rounded(cx + Math.sin(angle) * r * v), rounded(cy - Math.cos(angle) * r * v)] as const;
  };
  const polygon = (scores: number[], color: string, fill = false) => {
    const points = scores.map((score, i) => point(i, score).join(",")).join(" ");
    add(
      '<polygon points="' +
        points +
        '" stroke="' +
        color +
        '" stroke-width="' +
        (fill ? 2 : 1) +
        '" fill="' +
        (fill ? color : "none") +
        '" fill-opacity=".09"/>',
    );
  };
  for (let i = 1; i <= 4; i++)
    polygon(
      axes.map(() => i / 4),
      line,
    );
  const populations = axes.map((key) => data.models.flatMap((m) => m.scores[key] ?? []));
  axes.forEach((key, i) => {
    const [x, y] = point(i, q.narrow ? 1.29 : 1.26);
    edge(cx, cy, ...point(i, 1));
    label(
      key === "answer" ? "回答延迟" : indices[key],
      x,
      y + 4,
      muted,
      q.narrow ? 11 : 13,
      "middle",
    );
  });
  rows.forEach((m, j) => {
    // Ties share their midpoint percentile. An absent measurement never counts as zero.
    const values = axes.map((key, i) => {
      const v = m.scores[key]!;
      const p = populations[i];
      return (
        p.reduce((r, n) => r + (n === v ? 0.5 : Number(smallerIsBetter(key) ? n > v : n < v)), 0) /
        p.length
      );
    });
    polygon(values, colors[j], true);
    values.forEach((v, i) => {
      const [x, y] = point(i, v);
      add('<circle cx="' + x + '" cy="' + y + '" r="3" fill="' + colors[j] + '"/>');
    });
  });
  return {
    image: done(cy * 2),
    total: axes.length,
    page: 1,
    pages: 1,
    summary: rows.map((m) => m.name).join("、") + " 的 " + axes.length + " 个共同指标",
  };
}

function scatter(rows: Evaluation[], q: Query): RankChart {
  const { width, label, colors, add, edge, done, muted } = plot(q);
  const pts = rows
    .flatMap((row) => {
      const x = row.scores.speed,
        y = row.scores.intelligence;
      return x != null && y != null ? [{ x, y, name: row.name }] : [];
    })
    .sort((a, b) => b.y - a.y || b.x - a.x);
  if (!pts.length) return empty("没有同时具备速度和智能测评的模型。");
  const xMax = Math.max(1, Math.ceil(Math.max(...pts.map((p) => p.x)) / 10) * 10);
  const yMax = Math.max(1, Math.ceil(Math.max(...pts.map((p) => p.y)) / 5) * 5);
  const left = 35,
    right = width - 17,
    height = q.narrow ? 222 : 310,
    bottom = height + 29;
  const px = (x: number) => rounded(left + ((right - left) * x) / xMax),
    py = (y: number) => rounded(bottom - (height * y) / yMax);
  for (let i = 0; i <= 4; i++) {
    const x = (xMax * i) / 4,
      y = (yMax * i) / 4;
    edge(left, py(y), right, py(y));
    edge(px(x), bottom - height, px(x), bottom);
    label(format(x), px(x), bottom + 19, muted, 11, "middle");
    label(format(y), left - 6, py(y) + 4, muted, 11, "end");
  }
  label("智能指数", left, 13, muted, 11);
  label("输出速度 · Tokens/s", width - 4, bottom + 40, muted, 11, "end");
  let frontier = -Infinity;
  const line: string[] = [];
  for (const p of pts) {
    const x = px(p.x),
      y = py(p.y);
    const best = p.x > frontier;
    add(
      '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (best ? 4 : 3.4) +
        '" fill="' +
        colors[best ? 1 : 0] +
        '" opacity="' +
        (best ? 1 : 0.56) +
        '"/>',
    );
    if (best) {
      frontier = p.x;
      line.push(x + "," + y);
    }
  }
  add(
    '<polyline points="' +
      line.join(" ") +
      '" stroke="' +
      colors[1] +
      '" fill="none" stroke-dasharray="4 3" opacity=".7"/>',
  );
  const fastest = pts.reduce((a, b) => (a.x >= b.x ? a : b));
  return {
    image: done(bottom + 43),
    total: pts.length,
    page: 1,
    pages: 1,
    summary: "综合智能领先 · " + pts[0].name + "　输出最快 · " + fastest.name,
  };
}

export function renderChart(data: Snapshot, q: Query): RankChart {
  if (q.plot === "radar") return comparison(data, q);
  const term = q.query.toLocaleLowerCase();
  const filtered = data.models.filter(
    (m) =>
      (!q.vendor || m.vendor === q.vendor) &&
      (!term || (m.name + " " + m.vendor).toLocaleLowerCase().includes(term)),
  );
  if (q.plot === "scatter") return scatter(filtered, q);
  const { width, text, muted, add, label, colors, done } = plot(q);
  const rank = (row: Evaluation, m: Metric = q.metric) => row.scores[m]!;
  const sorted = data.models
    .filter((row) => rank(row) != null)
    .sort(
      (a, b) =>
        (rank(a) - rank(b)) * (smallerIsBetter(q.metric) ? 1 : -1) || a.name.localeCompare(b.name),
    );
  const limit = 10;
  const members = new Set(filtered);
  let starting = 1;
  const shown = sorted.flatMap((m, i) => {
    if (i === 0 || rank(m) !== rank(sorted[i - 1])) starting = i + 1;
    return members.has(m) ? [{ m, position: starting }] : [];
  });
  if (!shown.length) return empty("当前条件下没有可用数据。");
  const pages = Math.ceil(shown.length / limit),
    page = Math.min(q.page, pages);
  const max = Math.max(1, ...shown.map(({ m }) => rank(m)));
  const rows = shown.slice((page - 1) * limit, page * limit);
  const left = q.narrow ? 27 : 286,
    step = q.narrow ? 47 : 42;
  rows.forEach(({ m, position }, i) => {
    const top = i * step,
      y = top + (q.narrow ? 18 : 25);
    const main = position < 4 ? colors[0] : muted;
    label(
      String(position),
      q.narrow ? 19 : 27,
      y,
      main,
      q.narrow ? 11 : 12,
      "end",
      position < 4 ? 680 : 500,
    );
    label(
      truncate(m.name.replace(/, Default Fallback\)/g, ")"), q.narrow ? 30 : 34),
      q.narrow ? left : 42,
      y,
      text,
      q.narrow ? 12.4 : 13,
      "start",
      550,
    );
    const barTop = top + (q.narrow ? 26 : 10);
    const w = ((width - left - (q.narrow ? 3 : 72)) * rank(m)) / max;
    add(
      '<rect x="' +
        left +
        '" y="' +
        barTop +
        '" width="' +
        Math.max(0, w) +
        '" height="' +
        (q.narrow ? 8 : 21) +
        '" rx="4" fill="' +
        colors[0] +
        '" fill-opacity="' +
        (position < 4 ? 0.86 : 0.56) +
        '"/>',
    );
    label(format(rank(m)), width - 3, y, text, 13, "end", 600);
  });
  return {
    image: done(rows.length * step),
    matches: rows.map(({ m }) => ({ id: m.id, name: m.name })),
    total: shown.length,
    page,
    pages,
    summary: indices[q.metric] + " · " + rows.map(({ m }) => m.name).join("、"),
  };
}
