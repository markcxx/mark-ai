import { indices, priceMetric } from "../../shared/evaluations";
import type { Ranked } from "./rank";
import { figure, format, fit, short, round, type Query } from "./figure";

export function columnChart(rows: Ranked[], q: Query, page: number, pages: number, total: number) {
  // Allow horizontal panning inside the chart instead of shrinking the labels on touch devices.
  const small = (q.width ?? 850) < 570;
  const left = small ? 68 : 82;
  const min = left + 8 + rows.length * (small ? 48 : 45);
  const { width, label, mark, add, text, muted, line, color, edge, target, done } = figure({
    ...q,
    width: Math.max(min, q.width ?? 850),
  });
  const step = (width - left - 8) / rows.length;
  const bar = Math.min(70, step * 0.77);
  const base = small ? 206 : 278;
  const height = base - 14;
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  const power = 10 ** Math.floor(Math.log10(max / 4));
  const tick = ([1, 2, 2.5, 5, 10].find((n) => n * power >= max / 4) ?? 10) * power;
  for (let i = 0; i * tick <= max; i++) {
    const y = base - height * ((i * tick) / max);
    if (i)
      add(
        `<path d="M${left} ${round(y)}H${width - 5}" fill="none" stroke="${line}" stroke-dasharray="3 3"/>`,
      );
    else edge(left, base, width - 4, base, line);
    label(format(i * tick), left - 9, y + 4, muted, 11, "end");
  }
  const labelSpan = small ? 125 : 165;
  rows.forEach(({ model, value }, i) => {
    const x = left + step * (i + 0.5),
      h = (height * value) / max,
      y = base - h,
      r = Math.min(5, h / 2);
    const ink = color(model.vendor);
    if (h > 0)
      add(
        `<path fill="${ink}" d="M${round(x - bar / 2)} ${base}v-${round(h - r)}q0 -${r} ${r} -${r}h${round(bar - 2 * r)}q${r} 0 ${r} ${r}V${base}Z"/>`,
      );
    const digits = priceMetric(q.metric)
      ? 3
      : q.metric === "latency" || q.metric === "answer"
        ? 2
        : 1;
    const num = format(value, digits);
    const inside = h > 30 && num.length * 6.2 < bar - 3;
    label(
      num,
      x,
      inside ? y + 20 : y - 7,
      inside ? "white" : text,
      num.length > 5 ? 10 : 11.5,
      "middle",
      650,
    );
    mark(model.vendor, x - 10, base + 12, 20);
    const available = Math.min(labelSpan, (x - 2) * 1.39);
    add(`<g transform="translate(${round(x + 4)} ${base + 47}) rotate(-45)">`);
    const size = available < 132 ? 11 : 12;
    label(fit(short(model.name), available, size), 0, 0, text, size, "end");
    add("</g>");
    target(model, x - step / 2, 0, step, base + 41);
  });
  return done(
    base + 47 + labelSpan * 0.71,
    indices[q.metric] + " · " + rows.map(({ model }) => model.name).join("、"),
    total,
    {
      pages,
      page,
      matches: rows.map(({ model: { id, name } }) => ({ id, name })),
    },
  );
}
