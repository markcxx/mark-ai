import type { Provider, HostedModel } from "../../src/data/providers";
import {
  getThinkingPolicy,
  getThinkingRequestParameters,
  resolveThinkingEnabled,
} from "./thinking";
import type { Sampling } from "./wire";
import { ensure } from "../errors";

export function effort(options: Sampling) {
  return options.thinking === "quick"
    ? "low"
    : options.thinking === "deep"
      ? options.effort || "high"
      : undefined;
}

export function compatibilityThinking(provider: Provider, model: HostedModel, o: Sampling) {
  const id = model.remoteId;
  const policy = getThinkingPolicy({
    id,
    provider: provider.id,
    baseUrl: provider.endpoint,
    runtime: "openai-compatible",
  });
  const explicit = o.thinking === "deep" || o.thinking === "quick";
  const enable = o.thinking === "deep";
  const auto = provider.thinkingParameter ?? "auto";
  if (auto === "omit") return {};
  if (auto !== "auto") {
    if (!explicit || !model.features.includes("推理")) return {};
    if (auto === "reasoning_effort") return { reasoning_effort: effort(o) };
    if (auto === "enable_thinking") return { enable_thinking: enable };
    return { thinking: { type: enable ? "enabled" : "disabled" } };
  }
  if (/^(?:openai\/)?(?:gpt-[56]|o[134])/i.test(id) && !/-pro(?:-|$)/i.test(id)) {
    return { reasoning_effort: effort(o) };
  }
  const enabled = resolveThinkingEnabled(
    policy,
    explicit ? (enable ? "enabled" : "disabled") : "auto",
  );
  return getThinkingRequestParameters(policy, enabled);
}

export function anthropicOptions(model: HostedModel, o: Sampling, max: number) {
  const name = model.remoteId.replaceAll(".", "-");
  const adaptive = /claude-(opus|sonnet)-(?:4-[6-9]|[5-9])\b/i.test(name);
  const legacy = /claude-(?:(?:opus|sonnet|haiku)-4|3-7-sonnet)/i.test(name);
  if (!adaptive && !legacy) return { temperature: o.temperature };
  if (adaptive) {
    const level = effort(o);
    return level ? { thinking: { type: "adaptive" }, output_config: { effort: level } } : {};
  }
  if (o.thinking === "deep") {
    ensure(max > 1024, "此模型开启深度思考时，最大输出需要超过 1,024 个 Token，请在模型偏好中调整");
    const budget = { low: 1024, medium: 4096, high: 8192 }[o.effort || "medium"];
    return {
      thinking: {
        type: "enabled",
        budget_tokens: Math.min(budget, Math.max(1024, Math.floor(max * 0.6))),
      },
    };
  }
  return {
    temperature: o.temperature,
    thinking: o.thinking === "quick" ? { type: "disabled" } : undefined,
  };
}

export function geminiThinking(id: string, o: Sampling) {
  const quick = o.thinking === "quick",
    deep = o.thinking === "deep";
  if (/gemini-2\.5/i.test(id)) {
    const pro = /pro/i.test(id);
    return {
      includeThoughts: !quick,
      thinkingBudget: quick
        ? pro
          ? 128
          : 0
        : deep
          ? { low: 2048, medium: 8192, high: 16384 }[o.effort || "medium"]
          : undefined,
    };
  }
  if (/gemini-(?:[34]|helium)/i.test(id))
    return {
      includeThoughts: !quick,
      thinkingLevel: quick ? "low" : deep ? "high" : undefined,
    };
}
