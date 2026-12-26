import { indices, indexAxes, capabilityAxes } from "../../shared/evaluations";
import type { Evaluation } from "./catalog";
import { figure, empty, format, short, fit, type Query } from "./figure";
import { ranked } from "./rank";

export function matrix(models: Evaluation[], q: Query) {
  const axes = capabilityAxes.filter((k) => models.some((m) => m.scores[k] != null));
  const metric = axes.includes(q.metric) ? q.metric : "intelligence";
  const eligible = models.filter((m) => axes.some((k) => m.scores[k] != null));
  const rows = ranked(eligible, metric, q).slice(0, q.limit);
  if (!axes.length || !rows.length) return empty("没有符合筛选条件的专业能力评测。");
  const { width, label, mark, rect, text, muted, target, done, line, colors } = figure({
    ...q,
    width: Math.max(q.width ?? 850, 224 + axes.length * 76),
  });
  const left = Math.min(width * 0.32, 295),
    step = 39,
    slot = (width - left) / axes.length;
  const max = Math.max(1, ...rows.flatMap((r) => axes.map((k) => r.model.scores[k] ?? 0)));
  label("模型", 3, 18, muted, 12);
  axes.forEach((k, i) => label(indices[k], left + slot * (i + 0.5), 18, muted, 12, "middle"));
  rows.forEach(({ model }, i) => {
    const y = 32 + step * i;
    const values = axes.map((k) => model.scores[k]),
      best = Math.max(...values.map((n) => n ?? -1));
    mark(model.vendor, 2, y + 8, 18);
    label(fit(short(model.name), left - 37, 12.5), 29, y + 21, text, 12.5);
    values.forEach((v, j) => {
      const x = left + j * slot;
      if (v == null) {
        rect(x, y, slot - 4, step - 4, 5, line, 0.52);
        label("–", x + slot * 0.5 - 2, y + 22, muted, 13, "middle");
        return;
      }
      const level = v / max;
      rect(x, y, slot - 4, step - 4, 5, colors[0], 0.08 + 0.91 * level ** 1.8);
      if (values.filter((n) => n != null).length > 1 && v === best)
        label("★", x + slot - 14, y + 11, level > 0.78 ? "#fff" : text, 8, "middle");
    });
    target(model, 0, y, width, step);
  });
  return done(
    step * rows.length + 32,
    "专业能力矩阵 · " + axes.map((k) => indices[k]).join("、"),
    rows.length,
  );
}

export function grouped(models: Evaluation[], q: Query) {
  const keys = [...indexAxes, ...capabilityAxes]
    .filter((k) => models.some((m) => m.scores[k] != null))
    .slice(0, 3);
  if (keys.length < 2) return empty("当前只有一项指数可用。");
  const rows = ranked(models, "intelligence", q).slice(0, 10);
  if (!rows.length) return empty("没有符合筛选条件的模型。");
  const { width, label, text, colors, rect, mark, done, dot, target, line, edge } = figure({
    ...q,
    width: Math.max(530, q.width ?? 850),
  });
  const max = Math.max(1, ...rows.flatMap((r) => keys.map((k) => r.model.scores[k] ?? 0)));
  const step = 12 * keys.length + 18,
    left = Math.min(width * 0.4, 288);
  keys.forEach((k, i) => {
    const x = width - keys.length * 88 + i * 88 + 4;
    dot(x, 12, 4, colors[i]);
    label(indices[k], x + 11, 16, text, 12);
  });
  rows.forEach(({ model }, i) => {
    const y = 30 + i * step;
    mark(model.vendor, 3, y + step / 2 - 9, 18);
    label(fit(short(model.name), left - 39, 12.5), 30, y + step / 2 + 4, text, 12.5);
    edge(0, y, width, y, line);
    keys.forEach((k, j) => {
      const v = model.scores[k];
      if (v == null) return;
      const w = ((width - left - 45) * v) / max;
      rect(left, y + 10 + j * 12, w, 8, 2, colors[j]);
      label(format(v, 1), left + w + 5, y + 18 + j * 12, text, 10.5);
    });
    target(model, 0, y, width, step);
  });
  return done(
    30 + rows.length * step,
    keys.map((k) => indices[k]).join("、") + " · 头部型号对比",
    rows.length,
  );
}
