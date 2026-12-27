import type { Model } from "../src/data/catalog";
import type { HostedModel } from "../src/data/providers";

// These IDs denote the creators of models, never the vendors selling access.
export const manufacturers = [
  {
    id: "openai",
    name: "OpenAI",
    logo: "openai",
    pattern: /^(?:openai|chatgpt|gpt|codex|dall-e|o[1-9])(?:\b|[-\s_])/i,
  },
  {
    id: "anthropic",
    name: "Anthropic",
    logo: "claude",
    color: "#dc745a",
    pattern: /^(?:claude|anthropic)/i,
  },
  {
    id: "google",
    name: "Google",
    logo: "gemini-color",
    pattern: /^(?:gemini|gemma|imagen|nano[ -]?banana|google\b)/i,
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    logo: "deepseek",
    color: "#5068ff",
    pattern: /^(?:deep[ -]?seek|深度求索)/i,
  },
  {
    id: "qwen",
    name: "阿里巴巴",
    logo: "qwen",
    color: "#6755f6",
    pattern: /^(?:qwen|qwq|wan[\d-]|通义|千问|万相)/i,
  },
  {
    id: "doubao",
    name: "字节跳动",
    logo: "doubao-color",
    pattern: /^(?:doubao|豆包|seedance|seedream|bytedance)/i,
  },
  {
    id: "zhipu",
    name: "智谱 AI",
    logo: "zhipu",
    color: "#3165ff",
    pattern: /^(?:glm|chatglm|cogview|zhipu|智谱)/i,
  },
  { id: "moonshot", name: "月之暗面", logo: "moonshot", pattern: /^(?:kimi|moonshot|月之暗面)/i },
  { id: "minimax", name: "MiniMax", logo: "minimax", color: "#ec3853", pattern: /^mini[ -]?max/i },
  { id: "xai", name: "xAI", logo: "xai", pattern: /^(?:grok|xai)/i },
  { id: "xiaomi", name: "小米", logo: "xiaomimimo", pattern: /^(?:mimo|xiaomi|小米)/i },
  {
    id: "mistral",
    name: "Mistral AI",
    logo: "mistral",
    color: "#ef8012",
    pattern: /^(?:mistral|mixtral|pixtral|codestral)/i,
  },
  { id: "meta", name: "Meta", logo: "meta", color: "#1269fb", pattern: /^(?:llama|meta-llama)/i },
  { id: "other", name: "其他模型", logo: "custom", pattern: /^$/ },
] as const;
export type ManufacturerId = (typeof manufacturers)[number]["id"];
export type Brand = { id: ManufacturerId; name: string; logo: string; color?: string };
export type ModelGroup = Brand & { models: Model[] };
type Input = Pick<HostedModel, "remoteId" | "name" | "logo" | "image" | "manufacturer">;

// Some gateways list the /responses/compact routing alias alongside chat models.
// Inspect the upstream identifier as well as the editable display name.
export function isCompactionModel(model: { remoteId?: string; name: string; id: string }) {
  return [model.remoteId, model.name, model.id.split("/").at(-1)].some(
    (s) =>
      s &&
      /(?:^|[-_\s/])openai[-_]compact(?:$|[-_\s/])|^gpt[-_ ].*[-_ ]compact(?:ion)?(?:\b|_)|压缩专用/i.test(
        s,
      ),
  );
}

export function manufacturerOf(m: Input): Brand {
  const leaf = m.remoteId.split("/").at(-1)!.trim();
  const brand =
    manufacturers.find((b) => b.id === m.manufacturer) ||
    manufacturers.find((b) => leaf && b.pattern.test(leaf)) ||
    manufacturers.find((b) => m.name && b.pattern.test(m.name)) ||
    manufacturers.find((b) => b.logo === m.logo && m.logo !== "custom") ||
    manufacturers.at(-1)!;
  return {
    id: brand.id,
    name: brand.name,
    logo: brand.logo,
    color: "color" in brand ? brand.color : undefined,
  };
}

export function isPublicId(id: string) {
  const [brand, ...parts] = id.split("/");
  return (
    manufacturers.some((b) => b.id === brand) &&
    (parts.length === 1 || (parts.length === 2 && parts[0] === "image")) &&
    /^[\p{L}\p{N}.+-]+$/u.test(parts.at(-1)!)
  );
}

const terms: Record<string, string> = {
  gpt: "GPT",
  glm: "GLM",
  vl: "VL",
  ai: "AI",
  ga: "GA",
  r1: "R1",
  v3: "V3",
  v4: "V4",
  v5: "V5",
  minimax: "MiniMax",
  deepseek: "DeepSeek",
  mimo: "MiMo",
  openai: "OpenAI",
  chatgpt: "ChatGPT",
  tts: "TTS",
  api: "API",
  instruct: "Instruct",
  xai: "xAI",
  "flash-lite": "Flash-Lite",
};
function title(value: string) {
  return value
    .split(/[\s_/-]+/)
    .filter(Boolean)
    .map((token) => {
      if (/^a?\d+(?:\.\d+)?[bkt]$/i.test(token)) return token.toUpperCase();
      return (
        (Object.hasOwn(terms, token) && terms[token]) || token[0].toUpperCase() + token.slice(1)
      );
    })
    .join(" ");
}
function cleanVersion(value: string) {
  return value
    .trim()
    .normalize("NFKC")
    .replace(
      /(?:[\s·_-]+(?:20\d\d-\d\d-\d\d|(?:20)?\d{6}|(?:0[1-9]|1[012])(?:[012]\d|3[01])|ga|latest|highspeed|高速|preview))+$/i,
      "",
    )
    .trim();
}

// Keep model tiers distinct. Only known version formats are interchangeable.
// An intentional operator alias without a technical model name takes precedence.
export function modelLabel(m: Input) {
  const raw = m.remoteId.split("/").at(-1)!.trim();
  // A few legacy imports used "relay · model" or "relay/model" as a name.
  // Keep deliberate aliases while stripping relay qualifiers from known models.
  const pieces = m.name.trim().split(/\s*(?:[·|/]|[（(【])\s*/);
  const named = pieces.find((piece) => piece && manufacturers.some((b) => b.pattern.test(piece)));
  const label = (named && pieces.length > 1 ? named : m.name.trim()) || raw;
  const canonical = cleanVersion(label).replace(
    /^(?:openai|anthropic|google)\s+(?=gpt|claude|gemini)/i,
    "",
  );
  const k = canonical
    .toLowerCase()
    .replace(/^(claude.*?)[\s_-]+(?:20\d{6}[-_ ]+)?thinking$/, "$1")
    .replace(/[\s_·]+/g, "-");
  const match = (re: RegExp) => k.match(re);
  let x;
  if ((x = match(/^deep-?seek[- ]?(?:v)?(\d+)(?:[.-](\d+))?(?:-(.*))?$/))) {
    const ver = x[1] + (x[2] ? "." + x[2] : "");
    return ("DeepSeek V" + ver + " " + title(x[3] || "")).trim();
  }
  if (k === "deepseek-flash") return "DeepSeek V4.1 Flash";
  if ((x = match(/^(?:豆包|doubao)-?(?:seed-)?(\d+)[.-](\d+)(?:-(.*))?$/))) {
    return ("豆包-" + x[1] + "." + x[2] + " " + title(x[3] || "")).trim();
  }
  if ((x = match(/^claude-(opus|sonnet|haiku)-(\d+)(?:[.-](\d+))?(?:-(.*))?$/))) {
    const suffix = x[4] && x[4] !== "thinking" ? " " + title(x[4]) : "";
    return "Claude " + title(x[1]) + " " + x[2] + (x[3] ? "." + x[3] : "") + suffix;
  }
  if ((x = match(/^qwen-?(\d+(?:\.\d+)?)(?:-(.*))?$/))) {
    return ("Qwen " + x[1] + " " + title(x[2] || "")).trim();
  }
  if ((x = match(/^(gpt|glm)-?(\d+)(?:[.-](\d+))?(?:-(.*))?$/))) {
    return (
      x[1].toUpperCase() +
      "-" +
      x[2] +
      (x[3] ? "." + x[3] : "") +
      " " +
      title(x[4] || "")
    ).trim();
  }
  if ((x = match(/^wan-?(\d+(?:\.\d+)?)-image(?:-(.+))?$/)))
    return ("万相 " + x[1] + " " + title(x[2] || "")).trim();
  if ((x = match(/^qwen-image(?:-(.*))?$/))) return ("Qwen Image " + title(x[1] || "")).trim();
  if ((x = match(/^gpt-image(?:-(.*))?$/))) return ("GPT Image " + title(x[1] || "")).trim();
  if (/^(gemini|kimi|grok|minimax|mimo|qwen|deepseek|codex)-/.test(k))
    return title(k).replace(/Flash Lite$/, "Flash-Lite");
  return label.normalize("NFKC").replace(/\s+/g, " ").trim();
}
export function modelIdentity(m: Input) {
  const brand = manufacturerOf(m);
  const name = modelLabel(m);
  const code =
    name
      .toLowerCase()
      .replace(/^豆包/, "doubao")
      .replace(/^万相/, "wan")
      .replace(/[^\p{L}\p{N}.+]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "custom";
  // Separate image and chat contracts even if the operator gives both the same name.
  const id = brand.id + "/" + (m.image ? "image/" : "") + code;
  return { brand, name, id };
}
