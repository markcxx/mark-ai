import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  executeCalculateExpression,
  executeConvertUnits,
  executeSummarizeNumbers,
} from "./calculator";
import { searchTavily, type TavilySearchResponse } from "../search/tavily";
import { readWebpage } from "../search/webpage";
import { imageRoute } from "../search/media";
import { publicResourceUrl, type WebImageCandidate } from "../search/web-assets";
import { webUrl } from "./network";
import type { Library } from "../storage/files";
import { ensure, RequestError } from "../errors";
import type { Dispatch } from "../../shared/protocol";
import type { Source, Step, ToolId } from "../../src/lib/types";
import type { ChatRequest } from "./validation";
import type { Call, FunctionSpec } from "./wire";
type Definition = FunctionSpec & { skill: ToolId; kind: Step["kind"]; title: string };
const text = { type: "string" },
  number = { type: "number" };
function fn(
  skill: ToolId,
  name: string,
  title: string,
  description: string,
  properties: object,
  required = Object.keys(properties),
  kind: Step["kind"] = skill,
): Definition {
  return {
    name,
    skill,
    kind,
    title,
    description,
    parameters: { type: "object", properties, required, additionalProperties: false },
  };
}
export const definitions = [
  fn(
    "calculator",
    "calculate_expression",
    "计算表达式",
    "精确计算算式。支持 + - * / % ^、括号和 sqrt、sin、log 等函数。",
    { expression: text, precision: number },
    ["expression"],
  ),
  fn("calculator", "summarize_numbers", "统计数列", "返回计数、总和、极值、平均数和中位数。", {
    numbers: { type: "array", items: number },
  }),
  fn(
    "calculator",
    "convert_units",
    "换算单位",
    "长度 cm m km mm in ft yd mi，质量 mg g kg lb oz，时间 ms s min h day，温度 C F K。",
    { value: number, from: text, to: text },
  ),
  fn(
    "web",
    "web_search",
    "联网搜索",
    "仅在确需外部证据或最新信息时调用。不要为日常对话、平台介绍或用户提供的文本调用。只输入搜索关键词，不得附加私人上下文。",
    { query: text },
    ["query"],
    "search",
  ),
  fn(
    "web",
    "read_page",
    "阅读网页",
    "读取用户或搜索结果提供的公开网页，提取原文与证据。",
    { url: text },
    ["url"],
    "read",
  ),
  fn(
    "chart",
    "render_chart",
    "绘制图表",
    "用数据绘制交互式折线图或柱状图。每个系列的数据数量要与横轴一致。",
    {
      title: text,
      labels: { type: "array", items: text },
      unit: text,
      series: {
        type: "array",
        items: {
          type: "object",
          properties: { name: text, values: { type: "array", items: number } },
          required: ["name", "values"],
        },
      },
    },
    ["title", "labels", "series"],
  ),
  fn(
    "canvas",
    "render_html",
    "生成网页",
    "创建一个可在隔离预览中运行的完整 HTML 单文件，内联 CSS 和 JavaScript，无网络访问。",
    { title: text, html: text },
  ),
];

const chart = z.object({
  title: z.string().max(200),
  labels: z.array(z.coerce.string().max(120)).min(1).max(500),
  unit: z.string().max(30).default(""),
  series: z
    .array(z.object({ name: z.string().max(100), values: z.array(z.number()).max(500) }))
    .min(1)
    .max(20),
});
const cached = new Map<string, { until: number; response: TavilySearchResponse }>();
export async function search(
  user: string,
  query: string,
  options: ChatRequest["search"],
  signal: AbortSignal,
) {
  const k = JSON.stringify([user, query, options]);
  const hit = cached.get(k);
  if (hit && hit.until > Date.now()) return hit.response;
  const range: Record<string, string> = { "1": "day", "7": "week", "30": "month", "365": "year" };
  const result = await searchTavily({
    query,
    signal,
    locale: options.locale,
    region: options.region,
    maxResults: options.count,
    searchDepth:
      options.depth === "deep" ? "advanced" : options.depth === "quick" ? "fast" : "basic",
    timeRange: range[options.period],
    includeImages: options.images,
    includeDomains: options.include.length ? options.include : undefined,
    includeDomainsMode: options.include.length ? "prefer" : undefined,
    excludeDomains: options.exclude.length ? options.exclude : undefined,
  });
  if (options.cache) {
    for (const [id, row] of cached) if (row.until < Date.now()) cached.delete(id);
    if (cached.size >= 100) cached.delete(cached.keys().next().value!);
    cached.set(k, { until: Date.now() + options.cache * 60000, response: result });
  }
  return result;
}
function domain(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}
function addSource(
  user: string,
  sources: Source[],
  url: string,
  title: string,
  description: string,
  icon?: string,
  date?: string,
) {
  const prev = sources.find((s) => s.url === url);
  if (prev) return prev;
  const site = domain(url);
  const candidate = publicResourceUrl(icon, url);
  const favicon =
    candidate?.startsWith("https://") && domain(candidate) === site
      ? imageRoute(user, candidate)
      : undefined;
  const publishedDate =
    date && Number.isFinite(Date.parse(date))
      ? new Date(date).toISOString().slice(0, 10)
      : undefined;
  const next = {
    id: String(sources.length + 1),
    url,
    favicon,
    publishedDate,
    title: title || site,
    description: description.slice(0, 800),
    site,
    mark: site[0]?.toUpperCase() || "↗",
    color: "#71717a",
  };
  sources.push(next);
  return next;
}
function parse(call: Call): Record<string, unknown> {
  try {
    return z.record(z.string(), z.unknown()).parse(JSON.parse(call.args || "{}"));
  } catch {
    throw new RequestError(400, "技能参数格式有误，请重新生成");
  }
}
export type Approve = (id: string, signal: AbortSignal) => Promise<boolean>;
export function sessionSkills(
  user: string,
  input: ChatRequest,
  send: Dispatch,
  signal: AbortSignal,
  approval: Approve,
  library: Library,
) {
  const sources: Source[] = [];
  const shown = new Set<string>();
  function shareImages(images?: WebImageCandidate[]) {
    if (
      !input.search.images ||
      !images?.length ||
      !/图[片像]|照片|配图|实拍|外观|长什么样|photo|image|picture/i.test(input.prompt)
    )
      return;
    const items = images
      .filter((i) => !shown.has(i.url) && i.url.startsWith("https://"))
      .slice(0, 6)
      .flatMap((i) => {
        const host = domain(i.url);
        if (input.search.exclude.some((d) => host === d || host.endsWith("." + d))) return [];
        const previewUrl = imageRoute(user, i.url);
        if (!previewUrl) return [];
        shown.add(i.url);
        return {
          url: i.url,
          previewUrl,
          sourceUrl: i.sourceUrl,
          name: i.title,
          alt: i.description || i.title,
          width: 1200,
          height: 800,
        };
      });
    if (items.length) send({ type: "block", block: { kind: "photos", items } });
  }
  const enabled = definitions.filter(
    (fn) => input.tools.includes(fn.skill) && (input.search.read || fn.kind !== "read"),
  );
  async function run(call: Call) {
    const def = enabled.find((d) => d.name === call.name);
    if (!def) return JSON.stringify({ error: "当前对话没有启用此技能。" });
    const { kind, skill, title } = def;
    const ask = input.confirm.includes(skill);
    const step: Step = {
      callId: randomUUID(),
      kind,
      title,
      running: "正在" + title,
      detail: "",
      duration: 0,
      input: call.args.slice(0, 24000),
      askTool: skill,
      consent: ask ? "pending" : undefined,
    };
    const start = Date.now();
    let result: unknown;
    try {
      const args = parse(call);
      step.detail = String(args.query || args.url || args.expression || args.title || title).slice(
        0,
        300,
      );
      send({ type: "step", step, done: false });
      if (ask) {
        const ok = await approval(step.callId!, signal);
        step.consent = ok ? "granted" : "declined";
        if (!ok) {
          step.title = "已跳过" + title;
          step.detail = "已取消本次操作";
          return JSON.stringify({
            declined: true,
            message: "用户已拒绝本次操作，请勿再次请求同一操作。",
          });
        }
        send({ type: "step", step, done: false });
      }
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(input.toolTimeout * 1000)]);
      if (skill === "calculator") {
        const fn =
          call.name === "convert_units"
            ? executeConvertUnits
            : call.name === "summarize_numbers"
              ? executeSummarizeNumbers
              : executeCalculateExpression;
        const { content } = await fn(args);
        result = content;
        if (content.result !== undefined) {
          const expression = String(
            content.expression ?? String(content.input) + " " + String(content.from),
          );
          const value = String(content.result) + (content.to ? " " + content.to : "");
          step.detail = expression + " = " + value;
          send({ type: "block", block: { kind: "calculation", expression, result: value } });
        } else step.detail = "统计了 " + content.count + " 个数值";
      } else if (kind === "search") {
        const query = z.string().trim().min(1).max(500).parse(args.query);
        const r = await search(user, query, input.search, timeout);
        const found = r.results.map((item) =>
          addSource(
            user,
            sources,
            item.url,
            item.title,
            item.content || "",
            item.favicon,
            item.publishedDate,
          ),
        );
        step.sourceIds = found.map((s) => s.id);
        step.title = "已搜索 " + found.length + " 个来源";
        send({ type: "sources", sources });
        result = found.map(({ id, title, url, description }) => ({
          id,
          title,
          url,
          description,
          citation: "[" + id + "](#ref-" + id + ")",
        }));
        shareImages(r.images);
      } else if (kind === "read") {
        const url = webUrl(z.string().parse(args.url));
        ensure(
          !input.search.exclude.some((d) => url.hostname === d || url.hostname.endsWith("." + d)),
          "该网站已在搜索设置中屏蔽",
        );
        const page = await readWebpage({ url: url.href, signal: timeout });
        const s = addSource(
          user,
          sources,
          page.url,
          page.title,
          page.description || page.content,
          page.favicon,
        );
        step.title = "已阅读网页";
        step.detail = s.title;
        step.sourceIds = [s.id];
        send({ type: "sources", sources });
        shareImages(page.images);
        result = { id: s.id, title: s.title, content: page.content.slice(0, 14000), url: s.url };
      } else if (skill === "chart") {
        const data = chart.parse(args);
        ensure(
          data.series.every((s) => s.values.length === data.labels.length),
          "各系列数据长度必须与横轴一致",
        );
        send({ type: "block", block: { kind: "chart", chart: data } });
        step.title = "已绘制图表";
        result = { rendered: data.title };
      } else if (skill === "canvas") {
        const html = z.string().min(1).max(800000).parse(args.html);
        const name =
          String(args.title || "网页预览")
            .slice(0, 80)
            .replace(/\.html?$/, "") + ".html";
        const file = await library.put(name, "text/html", Buffer.from(html), "output", "html");
        send({ type: "block", block: { kind: "file", file } });
        step.title = "已创建网页";
        result = { rendered: file.name, description: "可在对话中直接查看。请勿编造下载路径。" };
      }
      const output = JSON.stringify(result ?? { ok: true });
      step.output = output.slice(0, 24000);
      return output;
    } catch (error) {
      signal.throwIfAborted();
      step.failed = true;
      if (step.consent === "pending") {
        step.consent = "declined";
        step.error = "确认已超时，请重新发起";
        step.title = title + "未执行";
        throw new RequestError(408, step.error);
      }
      step.error =
        error instanceof Error && error.name === "TimeoutError"
          ? "技能执行超时，请调整超时设置或稍后重试"
          : error instanceof RequestError
            ? error.message
            : skill === "calculator" && error instanceof Error
              ? error.message
              : skill === "web"
                ? "无法获取网页信息，请检查联网服务或换一个来源"
                : "无法使用当前参数，请核对后重试";
      step.title = title + "失败";
      return JSON.stringify({ error: step.error });
    } finally {
      step.duration = Math.round((Date.now() - start) / 100) / 10;
      send({ type: "step", step, done: true });
    }
  }
  return {
    run,
    tools: enabled.map(({ name, description, parameters }) => ({ name, description, parameters })),
  };
}
