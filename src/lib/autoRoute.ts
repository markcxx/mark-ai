import type { Model } from "@/data/catalog";
import type { Generation } from "@/stores/generation";
import type { ChatOptions, Draft, ToolId, Turn } from "./types";
import { isCompactionModel } from "../../shared/model-identity";
import { estimateTokens } from "../../shared/context";

const light = /\b(?:flash|haiku|lite|mini|turbo|nano|air|fast|speed)\b/i;
const flagship = /\b(?:astra|opus|ultra|reasoner|neon|max|prime|pro|o[134])\b/i;
const codeModel = /\b(?:sonnet|coder|code|codex)\b/i;
const chatCandidate = (model: Model) =>
  !model.image &&
  !isCompactionModel(model) &&
  !/\bcompact(?:ion)?\b|auto[- ]review/i.test(model.name + " " + model.id.split("/").at(-1));
const codeTask =
  /代码|编程|编写.{0,12}(?:函数|脚本|程序)|重构|调试|报错|算法|接口|正则|堆栈|```|\b(?:python|sql|javascript|typescript|rust|react|debug|refactor|code|function|java|css|html|golang|api)\b/i;
const hardTask =
  /架构设计|系统设计|设计.{0,20}(?:架构|分布式|系统)|分布式|多步|深入分析|深度分析|严谨|推导|证明|推理题|复杂度分析|全面评估|综合分析|权衡|排查.{0,10}(?:并发|性能)|\b(?:prove|derive|architecture|trade-?offs?|in.depth|distributed)\b/i;
const shortTask =
  /翻译|润色|改写|改错|取名|纠错|提取|一句话|简短|问好|\b(?:translate|rewrite|proofread|summarize)\b/i;
const followup =
  /^(?:继续|接着|然后呢|再来|展开|详细说|补充|换个说法|go on|continue|tell me more)/i;

export function lastModel(turns?: Turn[]) {
  const last = turns?.at(-1);
  return last?.replies[last.current]?.modelId;
}

type Routing = Pick<
  Generation,
  "autoRouteMode" | "autoVisionRoute" | "autoLongCtxRoute" | "maxOutput"
>;
type Context = { historyTokens: number; previous?: string; active: Set<ToolId> };

// Estimate locally so routing never sends a copy of the conversation to a classifier.
export function chooseAutoModel(
  preferred: Model | undefined,
  models: Model[],
  draft: Draft,
  options: ChatOptions,
  vision: string,
  settings: Routing,
  { historyTokens, previous, active }: Context,
) {
  const images = draft.files.some((f) => f.kind === "image");
  const chat = models.filter(chatCandidate);
  const fallback = chat.find((m) => m.id === preferred?.id) ?? chat[0];
  if (images && !settings.autoVisionRoute) return fallback;
  let candidates = chat.filter((m) => !images || m.features.includes("视觉"));
  if (!candidates.length) return fallback;
  const tools =
    (active.has("web") && options.searchMode !== "always") ||
    [...active].some((t) => ["calculator", "chart", "canvas"].includes(t));
  if (tools) {
    const capable = candidates.filter((m) => m.features.includes("工具"));
    if (capable.length) candidates = capable;
  }
  const forced = images && candidates.find((m) => m.id === vision);
  if (forced) return forced;

  const text = draft.text.trim();
  const size =
    estimateTokens(text) +
    (draft.quotes ?? []).reduce((n, q) => n + estimateTokens(q.text), 0) +
    draft.files.reduce(
      (n, f) =>
        n +
        (f.kind === "image" ? 1024 : f.content ? estimateTokens(f.content) : (f.bytes ?? 0) / 2),
      0,
    );
  if (settings.autoLongCtxRoute) {
    const budget = historyTokens + size + settings.maxOutput + 1024;
    const fits = candidates.filter((m) => m.context * 1000 >= budget);
    if (!fits.length) return candidates.reduce((a, b) => (a.context >= b.context ? a : b));
    candidates = fits;
  }
  const mode = settings.autoRouteMode;
  const coding =
    active.has("canvas") || codeTask.test(text) || draft.files.some((f) => f.kind === "code");
  const deep =
    options.thinking === "deep" ||
    (options.thinking !== "quick" &&
      (mode === "quality" || (mode === "balanced" && (hardTask.test(text) || size > 6000))));
  const quick =
    !deep &&
    (mode === "speed" ||
      options.thinking === "quick" ||
      (!images &&
        !coding &&
        !draft.files.length &&
        (size < 24 || (size < 600 && shortTask.test(text)))));
  const keepLast =
    mode === "balanced" &&
    options.thinking === "auto" &&
    size < 40 &&
    followup.test(text) &&
    !coding &&
    !hardTask.test(text);

  // Prefer the right class before breaking ties by the configured default and catalog order.
  function rank(model: Model) {
    const name = model.name + " " + model.id.split("/").at(-1);
    const tier = light.test(name) ? "light" : flagship.test(name) ? "strong" : "standard";
    const preferredTier = deep ? "strong" : quick ? "light" : "standard";
    let score = tier === preferredTier ? 8 : tier === "standard" ? 4 : 0;
    if (deep && model.features.includes("推理")) score += 6;
    if (coding && codeModel.test(name)) score += 5;
    if (keepLast && model.id === previous) score += 20;
    if (model.id === preferred?.id) score += 1;
    return score;
  }
  return candidates.reduce((best, model) => (rank(model) > rank(best) ? model : best));
}
