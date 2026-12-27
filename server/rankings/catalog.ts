import { z } from "zod";
import { metricKeys, type Metric, type EvaluationInfo } from "../../shared/evaluations";
import { identity } from "../../shared/brands";
import { withKeys } from "../key-pool";
import { serviceFetch } from "../service-fetch";
import { ensure, RequestError } from "../errors";
import { config, revision, saveConfig } from "../db";
import { facilities } from "../catalog";

export type Evaluation = {
  id: string;
  name: string;
  vendor: string;
  scores: Partial<Record<Metric, number>>;
};
export type Snapshot = { date: number; version: string; models: Evaluation[] };
const stats = z.record(z.string(), z.unknown()).nullish();
const common = {
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1).max(180),
  slug: z.string().max(200),
};
const remote = z.object({
  ...common,
  model_creator: z.object({ name: z.string().max(100) }).nullish(),
  evaluations: stats,
  pricing: stats,
  performance_v3: stats,
});
const fallback = z.object({
  ...common,
  capabilities: stats,
  intelligence: z.number().nullish(),
  coding: z.number().nullish(),
  agentic: z.number().nullish(),
});
const version = z.union([z.string().min(1).max(20), z.number()]).transform(String);
const page = z.object({
  intelligence_index_version: version,
  data: z.array(remote).min(1),
  pagination: z.object({
    has_more: z.boolean(),
    page: z.number().optional(),
    total: z.number().optional(),
  }),
});
const fields = {
  intelligence: "intelligence",
  coding: "coding",
  agentic: "agentic",
  engineering: "engineering",
  strategy: "strategy_and_ops",
  finance: "finance_and_accounting",
  economics: "economics",
  legal: "legal",
  healthcare: "healthcare_and_medical",
};
const performanceKeys = {
  speed: "mean_output_tokens_per_second",
  latency: "mean_time_to_first_token_seconds",
  answer: "mean_time_to_first_answer_token_seconds",
};
function collect(raw: Record<string, unknown>) {
  const scores: Evaluation["scores"] = {};
  for (const m of metricKeys) {
    const value = raw[m];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) scores[m] = value;
  }
  return scores;
}
function decode(row: z.infer<typeof remote>): Evaluation {
  const values: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(fields))
    values[key] = row.evaluations?.["artificial_analysis_" + field + "_index"];
  for (const [key, field] of Object.entries(performanceKeys))
    values[key] = row.performance_v3?.[field];
  const input = row.pricing?.price_1m_input_tokens;
  const output = row.pricing?.price_1m_output_tokens;
  values.inputPrice = input;
  values.outputPrice = output;
  // MarkAI's own 3:1 estimate. Do not treat an absent price as a free model.
  if (typeof input === "number" && input >= 0 && typeof output === "number" && output >= 0)
    values.price = (3 * input + output) / 4;
  return {
    id: row.id,
    name: row.name,
    vendor: row.model_creator?.name || identity(row.slug).family,
    scores: collect(values),
  };
}
function snapshot(models: Evaluation[], version: string, date: number) {
  const rows = models.filter((m) => Object.keys(m.scores).length);
  ensure(
    rows.some((m) => m.scores.intelligence !== undefined) && Number.isFinite(date),
    "没有找到有效的模型评测",
    502,
  );
  return { date, version, models: rows };
}
export function readLegacy(raw: unknown) {
  const data = z
    .object({
      evaluationsUpdatedAt: z.string(),
      indexVersion: version,
      evaluations: z.array(fallback),
    })
    .parse(raw);
  const items = data.evaluations.map((row) => {
    const { id, name, slug, capabilities, intelligence, coding, agentic } = row;
    const family = identity(slug).family;
    // The old performance medians and v3 means cannot be compared.
    return {
      id,
      name,
      vendor: family === "自定义" ? "其他" : family,
      scores: collect({ ...capabilities, intelligence, coding, agentic }),
    };
  });
  return snapshot(items, data.indexVersion, Date.parse(data.evaluationsUpdatedAt));
}
export async function download(key: string, fetchPage = serviceFetch) {
  const models = new Map<string, Evaluation>();
  const timeout = AbortSignal.timeout(48000);
  let previous = "";
  for (let index = 1; ; index++) {
    const response = await withKeys("analysis", [key], timeout, (token) =>
      fetchPage("https://artificialanalysis.ai/api/v2/language/models/free?page=" + index, {
        headers: { "x-api-key": token },
        signal: timeout,
      }),
    );
    if (!response.ok) {
      await response.body?.cancel();
      throw new RequestError(502, "评测服务返回 " + response.status + "，已保留原数据");
    }
    const result = page.safeParse(await response.json());
    ensure(result.success, "评测响应格式变化，已保留原数据", 502);
    const { data, pagination, intelligence_index_version: version } = result.data;
    ensure(!previous || previous === version, "评测版本发生变化，请重新同步", 502);
    ensure(!pagination.page || pagination.page === index, "评测页码不连续，请重新同步", 502);
    previous = version;
    const size = models.size;
    for (const row of data) models.set(row.id, decode(row));
    ensure(models.size === size + data.length, "评测列表发生变化，请稍后再试", 502);
    if (!pagination.has_more) {
      ensure(
        !pagination.total || pagination.total === models.size,
        "评测数据不完整，请稍后再试",
        502,
      );
      break;
    }
  }
  return snapshot([...models.values()], previous, Date.now());
}
let cached: { revision: number; data: Snapshot | null } | undefined;
export function readRankings() {
  const current = revision("evaluations");
  if (current !== cached?.revision)
    cached = { revision: current, data: config<Snapshot | null>("evaluations", null) };
  return cached.data;
}
export function info(data: Snapshot | null): EvaluationInfo {
  const models = data?.models || [];
  return {
    date: data?.date ?? 0,
    version: data?.version ?? "",
    count: models.length,
    metrics: metricKeys.filter((metric) => models.some((m) => m.scores[metric] !== undefined)),
    vendors: [...new Set(models.map((m) => m.vendor))].sort(),
    models: models
      .filter((m) => Object.keys(m.scores).length >= 3)
      .sort((a, b) => (b.scores.intelligence ?? 0) - (a.scores.intelligence ?? 0))
      .map(({ id, name, vendor }) => ({ id, name, vendor })),
  };
}
let pending: Promise<Snapshot> | null = null;
export async function update() {
  if (pending) return pending;
  const key = facilities().analysis;
  ensure(key, "请先在系统服务中保存评测 API 密钥");
  pending = download(key)
    .then(async (data) => {
      ensure(facilities().analysis === key, "配置已变更，请重试", 409);
      await saveConfig("evaluations", data);
      return data;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
