import type { Task, Choices } from "../../shared/intent";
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
export function lastModel(turns?: Turn[]) {
  const last = turns?.at(-1);
  return last?.replies[last.current]?.modelId;
}

type Routing = Pick<
  Generation,
  "autoRouteMode" | "autoVisionRoute" | "autoLongCtxRoute" | "maxOutput"
>;
type Context = { historyTokens: number; previous?: string; active: Set<ToolId> };

// Construct a closed set of model IDs from the user's visible catalog. Task
// classification happens once on send, never while the user is still typing.
export function planAutoModels(
  preferred: Model | undefined,
  models: Model[],
  draft: Draft,
  options: ChatOptions,
  vision: string,
  settings: Routing,
  { historyTokens, previous, active }: Context,
) {
  const fixed = (fallback: Model | undefined) => ({
    fallback,
    choices: undefined as Choices | undefined,
  });
  const images = draft.files.some((f) => f.kind === "image");
  const chat = models.filter(chatCandidate);
  const fallback = chat.find((m) => m.id === preferred?.id) ?? chat[0];
  if (images && !settings.autoVisionRoute) return fixed(fallback);
  let candidates = chat.filter((m) => !images || m.features.includes("视觉"));
  if (!candidates.length) return fixed(fallback);
  const tools =
    (active.has("web") && options.searchMode !== "always") ||
    [...active].some((t) => ["calculator", "chart", "canvas"].includes(t));
  if (tools) {
    const capable = candidates.filter((m) => m.features.includes("工具"));
    if (capable.length) candidates = capable;
  }
  const forced = images && candidates.find((m) => m.id === vision);
  if (forced) return fixed(forced);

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
    if (!fits.length) return fixed(candidates.reduce((a, b) => (a.context >= b.context ? a : b)));
    candidates = fits;
  }
  const mode = settings.autoRouteMode;
  const hasCode = active.has("canvas") || draft.files.some((f) => f.kind === "code");
  const ranked = candidates.map((model) => {
    const name = model.name + " " + model.id.split("/").at(-1);
    const tier = light.test(name) ? "light" : flagship.test(name) ? "strong" : "standard";
    return { model, tier, code: codeModel.test(name) };
  });
  function pick(task: Task) {
    const coding = task === "code" || hasCode;
    // Thinking controls inference on the selected model. It must not collapse
    // every task into the same flagship candidate and bypass classification.
    const fast = mode === "speed" || options.thinking === "quick";
    const simple = task === "simple" && !images && !coding;
    const complex = task === "deep" || (mode === "quality" && task === "general");
    const preferredTier = fast || simple ? "light" : complex ? "strong" : "standard";
    const preferReasoning = options.thinking === "deep" || preferredTier === "strong";
    const keepLast = task === "follow" && mode === "balanced" && !fast;
    function rank({ model, tier, code }: (typeof ranked)[number]) {
      let score = tier === preferredTier ? 8 : tier === "standard" ? 4 : 0;
      if (preferReasoning && model.features.includes("推理")) score += 2;
      if (coding && code) score += 5;
      if (keepLast && model.id === previous) score += 20;
      if (model.id === preferred?.id) score += 1;
      return score;
    }
    return ranked.reduce((a, b) => (rank(b) > rank(a) ? b : a)).model;
  }
  const simple = pick("simple"),
    general = pick("general"),
    code = pick("code"),
    deep = pick("deep");
  const backup = hasCode
    ? code
    : size > 6000
      ? deep
      : size < 24 && !draft.files.length
        ? simple
        : general;
  const choices: Choices = {
    simple: simple.id,
    general: general.id,
    code: code.id,
    deep: deep.id,
    follow: pick("follow").id,
  };
  return new Set(Object.values(choices)).size === 1 ? fixed(backup) : { fallback: backup, choices };
}
