import { indices, type Metric } from "../../shared/evaluations";
import type { Evaluation } from "./catalog";
import { figure, empty, format, short, fit, type Query } from "./figure";
import { columnChart } from "./columns";
import { family } from "../../shared/evaluation-family";
import { ranked, type Ranked } from "./rank";

export function leaderboard(models: Evaluation[], q: Query) {
  const ranks = ranked(models, q.metric, q);
  if (!ranks.length) return empty("没有匹配的评测结果，请调整搜索词、厂商或推理档位。");
  const { width, text, muted, colors, mark, label, rect, target, color, done, line } = figure(q);
  const pages = Math.ceil(ranks.length / q.limit),
    page = Math.min(q.page, pages);
  const rows = ranks.slice((page - 1) * q.limit, page * q.limit);
  if (q.plot === "bars") return columnChart(rows, q, page, pages, ranks.length);
  const compact = width < 525,
    step = compact ? 51 : 43;
  const left = compact ? 28 : Math.min(334, Math.round(width * 0.5));
  const track = width - left - (compact ? 3 : 81);
  const max = Math.max(...ranks.map((r) => r.value)) || 1;
  rows.forEach(({ model, value, rank }, i) => {
    const top = i * step;
    const y = top + (compact ? 18 : 26);
    const ink = color(model.vendor);
    label(String(rank), 20, y, rank <= 3 ? colors[0] : muted, 12, "end", rank <= 3 ? 700 : 500);
    mark(model.vendor, 31, y - 13, 17);
    const size = compact ? 12.5 : 13;
    const number = format(value);
    const space = compact ? width - 57 - 12 - Math.max(38, number.length * 8) : left - 65;
    label(fit(short(model.name), space, size), 56, y, text, size, "start", 550);
    const h = compact ? 6 : 13,
      barY = top + (compact ? 28 : 15);
    rect(left, barY, track, h, 3, line, 0.53);
    if (value > 0) rect(left, barY, Math.max(1, (track * value) / max), h, 3, ink, 0.88);
    label(number, width - 3, y, text, compact ? 12 : 13, "end", 650);
    target(model, 0, top, width, step);
  });
  return done(
    rows.length * step,
    indices[q.metric] + " · " + rows.map(({ model }) => model.name).join("、"),
    ranks.length,
    {
      pages,
      page,
      matches: rows.map(({ model: { id, name } }) => ({ id, name })),
    },
  );
}

export function leaders(models: Evaluation[], q: Query) {
  const { width, text, label, mark, edge, muted, target, done } = figure(q);
  const intelligence = ranked(models, "intelligence", q);
  const count = Math.ceil(intelligence.length / 4);
  const floor = intelligence[count - 1]?.value;
  const top = intelligence.filter((m) => m.value >= floor);
  const options: [Metric, string, string, Ranked?][] = [
    ["intelligence", "综合智能第一", "分", intelligence[0]],
    ["coding", "编程能力第一", "分", ranked(models, "coding", q)[0]],
    ["engineering", "工程能力第一", "分", ranked(models, "engineering", q)[0]],
    ["speed", "输出最快", "Tokens/s", ranked(models, "speed", q)[0]],
    [
      "price",
      "高分组最低价",
      "美元 / 百万",
      ranked(
        top.map((r) => r.model),
        "price",
        q,
      )[0],
    ],
    ["latency", "首字最快", "秒", ranked(models, "latency", q)[0]],
  ];
  const winners = options.flatMap(([key, title, unit, best]) =>
    best ? [{ ...best, title, key, unit }] : [],
  );
  if (!winners.length) return empty("没有符合条件的模型");
  const selected = winners
    .filter((w) => w.key !== "engineering" || !winners.some((m) => m.key === "coding"))
    .slice(0, 4);
  const cols = Math.min(width < 720 ? 2 : 4, selected.length);
  const grid = width / cols,
    h = width < 720 ? 90 : 89;
  if (cols < selected.length) edge(0, h, width, h);
  selected.forEach(({ title, model, unit, value }, i) => {
    const x = (i % cols) * grid,
      y = Math.floor(i / cols) * h + 6,
      pad = cols > 1 && i % cols !== 0 ? (width < 720 ? 10 : 22) : 2;
    if (i % cols !== 0) edge(x, y - 5, x, y + h - 6);
    label(title, x + pad, y + 14, muted, grid < 150 ? 11 : 12.5, "start", 500);
    const size = grid < 155 ? 18 : 24;
    const num = format(value, unit === "分" || unit === "Tokens/s" ? 1 : 3);
    label(num, x + pad, y + 44, text, size, "start", 680);
    const unitX =
      x +
      pad +
      (num.length - 0.44 * (num.includes(".") || num.includes(",") ? 1 : 0)) * size * 0.61 +
      6;
    const suffix =
      unit === "美元 / 百万"
        ? grid > 212
          ? "美元 / 百万 Tokens"
          : "美元 / 百万"
        : unitX + unit.length * 9 < x + grid
          ? unit
          : unit === "Tokens/s"
            ? "T/s"
            : unit;
    if (unitX + suffix.length * 6 < x + grid) label(suffix, unitX, y + 43, muted, 11);
    mark(model.vendor, x + pad, y + 58, 16);
    const available = grid - pad - 28;
    const complete = short(model.name);
    const name = q.merge && fit(complete, available, 12) !== complete ? family(complete) : complete;
    label(
      fit(name, available, grid < 150 ? 11 : 12),
      x + pad + 22,
      y + 70,
      text,
      grid < 150 ? 11 : 12,
    );
    target(model, x, y - 6, grid, h);
  });
  return done(
    Math.ceil(selected.length / cols) * h,
    selected.map((r) => r.title + " · " + r.model.name).join("，"),
    selected.length,
  );
}

function byVendor(rows: Ranked[]) {
  const groups = new Map<string, { top: Ranked; count: number }>();
  for (const r of rows) {
    const name = r.model.vendor;
    const prior = groups.get(name);
    if (prior) prior.count++;
    else groups.set(name, { top: r, count: 1 });
  }
  return [...groups.values()];
}
export function vendors(rows: Ranked[], q: Query) {
  const { width, text, muted, mark, label, rect, color, done, target, line } = figure(q);
  const groups = byVendor(rows);
  const best = groups.slice(0, 8),
    step = 39;
  const max = best[0].top.value || 1;
  best.forEach(({ top: { model, value } }, i) => {
    const y = i * step;
    mark(model.vendor, 1, y + 4, 16);
    const name = fit(model.vendor, width * 0.42, 12.5);
    label(name, 25, y + 17, text, 12.5, "start", 600);
    const left = 25 + Math.min(width * 0.42, name.length * 7.7) + 9;
    label(fit(short(model.name), width - left - 45, 11.5), left, y + 17, muted, 11.5);
    label(format(value), width - 2, y + 17, text, 13, "end", 640);
    rect(25, y + 26, width - 27, 5, 2.5, line, 0.74);
    rect(25, y + 26, ((width - 27) * value) / max, 5, 2.5, color(model.vendor));
    target(model, 0, y, width, step);
  });
  return done(
    best.length * step,
    "各厂商综合智能最佳型号 · " + best.map((r) => r.top.model.name).join("、"),
    groups.length,
  );
}
export function share(rows: Ranked[], q: Query) {
  const all = rows.slice(0, 50);
  const groups = byVendor(all).sort((a, b) => b.count - a.count);
  const visible = groups
    .slice(0, groups.length > 6 ? 5 : 6)
    .map(({ top, count }) => ({ name: top.model.vendor, count }));
  const rest = groups.slice(visible.length).reduce((s, g) => s + g.count, 0);
  if (rest) visible.push({ name: "其他", count: rest });
  const { width, add, muted, text, color, dot, label, done } = figure(q);
  const h = width < 350 ? 223 : 250,
    r = Math.min(width * 0.167, 70),
    cx = r * 1.22 + 2,
    cy = h / 2;
  const x = cx + r + Math.max(20, width * 0.08);
  let start = 0;
  visible.forEach(({ name, count }, i) => {
    const length = 2 * Math.PI * r,
      n = (count / all.length) * length,
      ink = name === "其他" ? "#9fa7b4" : color(name);
    add(
      `<circle cx="${cx}" cy="${cy}" r="${r}" stroke-width="${r * 0.29}" fill="none" transform="rotate(-90 ${cx} ${cy})" stroke="${ink}" stroke-dasharray="${Math.max(n - (visible.length > 1 ? 2 : 0), 0.5)} ${length}" stroke-dashoffset="-${start}"/>`,
    );
    start += n;
    const y = cy + (i - (visible.length - 1) * 0.5) * 26;
    dot(x, y - 1, 4, ink);
    label(fit(name, width - x - 56, 12), x + 10, y + 3, text, 12);
    label(format((count / all.length) * 100, 1) + "%", width - 1, y + 3, muted, 12, "end");
  });
  label(String(all.length), cx, cy + 2, text, 24, "middle", 660);
  label("评测版本", cx, cy + 21, muted, 11, "middle");
  return done(h, "综合智能头部厂商分布 · " + groups.length + " 家厂商", all.length);
}
export function histogram(rows: Ranked[], q: Query) {
  const { width, muted, colors, rect, label, edge, done } = figure(q);
  const h = width < 350 ? 223 : 250;
  const step = 5;
  const bins = Array.from({ length: Math.floor(rows[0].value / step) + 1 }, () => 0);
  for (const row of rows) bins[Math.floor(row.value / step)]++;
  const max = Math.max(...bins);
  const base = h - 27,
    col = (width - 12) / bins.length;
  edge(2, base, width - 2, base);
  bins.forEach((n, i) => {
    const w = Math.min(40, col * 0.72),
      x = 6 + (i + 0.5) * col;
    const v = (n * (h - 54)) / max;
    if (n) {
      rect(x - w / 2, base - v, w, v, 3, colors[0], 0.34 + (0.65 * n) / max);
      if (col >= 15 || n === max) label(String(n), x, base - v - 6, muted, 10.5, "middle");
    }
    if (i % Math.max(1, Math.ceil(24 / col)) === 0)
      label(String(i * step), x, base + 17, muted, 10.5, "middle");
  });
  return done(h, "综合智能分布，每 5 分一档，按区间下限标注", rows.length);
}
