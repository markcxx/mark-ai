import { readFileSync, existsSync } from "node:fs";
import { evaluationBrand } from "../../shared/evaluation-brands";
import { z } from "zod";
import { metricKeys, plotTypes, type RankChart } from "../../shared/evaluations";

export const options = z.object({
  plot: z.enum(plotTypes).default("bars"),
  metric: z.enum(metricKeys).default("intelligence"),
  vendor: z.string().max(100).default(""),
  query: z.string().trim().max(100).default(""),
  ids: z.string().max(520).default(""),
  page: z.coerce.number().int().min(1).max(9999).default(1),
  limit: z.enum(["10", "20", "30"]).default("10").transform(Number),
  merge: z
    .enum(["0", "1"])
    .default("1")
    .transform((x) => x === "1"),
  width: z.coerce.number().int().min(240).max(1440).optional(),
  dark: z.literal("1").optional(),
  narrow: z.literal("1").optional(),
});
export type Query = z.infer<typeof options>;
const logos = ["purple", "white"].map((color) =>
  readFileSync(new URL("./analysis-" + color + ".png", import.meta.url)).toString("base64"),
);

const icons = new Map<string, string>();
const xml = (value: string) =>
  value
    .replace(/\p{Cc}/gu, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const round = (n: number) => Number(n.toFixed(2));
export function format(n: number, digits = 2) {
  if (n !== 0 && Math.abs(n) < 0.0001) return n.toExponential(1);
  return Number(n.toFixed(n > 0 && n < 0.1 ? 4 : digits)).toLocaleString("en-US", {
    maximumFractionDigits: 4,
  });
}
export const short = (s: string) =>
  s.replace(/, Default Fallback\)/gi, ")").replace(/, (?:Based on |[^)]+Fallback)[^)]*\)/gi, ")");
export function fit(s: string, space: number, size = 13) {
  let width = 0,
    txt = "";
  for (const ch of s) {
    width +=
      size *
      (ch.charCodeAt(0) > 127
        ? 1.04
        : /[il.\s()\-,]/.test(ch)
          ? 0.35
          : /[MW@]/.test(ch)
            ? 0.94
            : /[A-Z]/.test(ch)
              ? 0.74
              : 0.61);
    if (width > space) return txt.slice(0, -1) + "…";
    txt += ch;
  }
  return txt;
}
export function empty(summary: string): RankChart {
  return { total: 0, pages: 1, page: 1, summary };
}
export function figure(q: Query) {
  const dark = !!q.dark,
    width = q.width ?? (q.narrow ? 310 : 850);
  const text = dark ? "#ededf0" : "#222429",
    muted = dark ? "#acacb5" : "#6c737f",
    line = dark ? "#37373d" : "#e9ebef",
    surface = dark ? "#19191c" : "#ffffff";
  const colors = dark
    ? ["#8eafff", "#4dc9ac", "#ffa477", "#b7a1fe"]
    : ["#4877ea", "#159779", "#e48b40", "#8e68e8"];
  const used = new Set<string>();
  const chunks: string[] = [],
    targets: NonNullable<RankChart["targets"]> = [];
  const add = (s: string) => {
    chunks.push(s);
  };
  const label = (
    name: string,
    x: number,
    y: number,
    fill = text,
    size = 13,
    anchor = "start",
    weight = 500,
  ) =>
    add(
      `<text x="${round(x)}" y="${round(y)}" fill="${fill}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}">${xml(name)}</text>`,
    );
  const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, alpha = 1) =>
    add(
      `<rect x="${round(x)}" y="${round(y)}" width="${Math.max(0, round(w))}" height="${round(h)}" rx="${r}" fill="${fill}" opacity="${round(alpha)}"/>`,
    );
  const edge = (x: number, y: number, x2: number, y2: number, color = line) =>
    add(
      `<line x1="${round(x)}" x2="${round(x2)}" y1="${round(y)}" y2="${round(y2)}" stroke="${color}"/>`,
    );
  const dot = (x: number, y: number, r: number, color: string, opacity = 1) =>
    add(
      `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${color}" opacity="${opacity}"/>`,
    );
  const color = (name: string) => {
    return dark && name === "OpenAI" ? "#798296" : evaluationBrand(name).series;
  };
  const mark = (name: string, x: number, y: number, s = 17) => {
    const brand = evaluationBrand(name);
    const id = brand.logo;
    if (id === "custom") {
      rect(x, y, s, s, 4, color(name), 0.18);
      label(name.charAt(0).toUpperCase(), x + s / 2, y + s * 0.73, text, s * 0.64, "middle", 600);
      return;
    }
    if (
      dark &&
      ["aws-color", "celeris", "reflection-color", "sarvam", "longcat-color"].includes(id)
    )
      rect(x - 1, y - 1, s + 2, s + 2, 4, "#fff");
    const ink = brand.color ?? text,
      key = id + ink;
    if (!icons.has(key)) {
      const root = existsSync("public/images/model-icons") ? "public" : "dist";
      const path = root + "/images/model-icons/" + id + ".";
      const content = brand.raster
        ? readFileSync(path + brand.raster)
        : Buffer.from(
            readFileSync(path + "svg", "utf-8")
              .replaceAll("currentColor", ink)
              .replaceAll('"1em"', '"24"'),
          );
      icons.set(key, content.toString("base64"));
    }
    const nameId = "icon-" + key.replace(/[^a-z0-9]/gi, "");
    if (!used.has(key)) {
      used.add(key);
      add(
        `<defs><image id="${nameId}" href="data:image/${brand.raster ?? "svg+xml"};base64,${icons.get(key)}" width="24" height="24"/></defs>`,
      );
    }
    add(`<use href="#${nameId}" transform="translate(${round(x)} ${round(y)}) scale(${s / 24})"/>`);
  };
  const target = (row: { name: string; id: string }, x: number, y: number, w: number, h: number) =>
    targets.push({ id: row.id, name: row.name, x, y, w, h });
  const done = (
    height: number,
    summary: string,
    total: number,
    meta: Partial<RankChart> = {},
  ): RankChart => {
    const h = height + 29;
    add(
      `<image href="data:image/png;base64,${logos[dark ? 1 : 0]}" x="${width - 117}" y="${height + 11}" width="116" height="13"/>`,
    );
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}"><g font-family="system-ui, -apple-system, PingFang SC, sans-serif" font-variant-numeric="tabular-nums">${chunks.join("")}</g></svg>`;
    return {
      summary,
      total,
      page: 1,
      pages: 1,
      canvasWidth: width,
      ...meta,
      image: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64"),
      targets: targets.map((t) => ({
        ...t,
        x: t.x / width,
        y: t.y / h,
        w: t.w / width,
        h: t.h / h,
      })),
    };
  };
  return {
    width,
    dark,
    text,
    muted,
    line,
    surface,
    colors,
    add,
    label,
    rect,
    edge,
    dot,
    color,
    mark,
    target,
    done,
  };
}
