import type { ThinkingParameter } from "../../shared/thinking-parameters";
import type { ModelGroup } from "../../shared/model-identity";
import type { Model } from "./catalog";

export const protocols = [
  ["openai", "OpenAI 兼容"],
  ["responses", "OpenAI Responses"],
  ["anthropic", "Anthropic Messages"],
  ["google", "Google Gemini"],
  ["ollama", "Ollama"],
] as const;
export type Protocol = (typeof protocols)[number][0];
export type HostedModel = Model & {
  manufacturer?: import("../../shared/model-identity").ManufacturerId;
  remoteId: string;
  published: boolean;
  image?: boolean;
  maxOutput?: number;
  tags?: string[];
};
export type CustomHeader = { key: string; value: string };
export type Provider = {
  id: string;
  name: string;
  protocol: Protocol;
  thinkingParameter?: ThinkingParameter;
  endpoint: string;
  imageEndpoint?: string;
  enabled: boolean;
  credential: boolean;
  apiKey?: string;
  backupKeys?: string[];
  latency: number | null;
  connection?: import("../../shared/model-checks").CheckStamp;
  timeout?: string;
  retries?: string;
  channelTag?: string;
  priority?: number;
  weight?: number;
  rpmLimit?: number;
  customHeaders?: CustomHeader[];
  note?: string;
  isCustom?: boolean;
  models: HostedModel[];
  logo: string;
  color?: string;
};

export type ChannelTemplate = {
  id: string;
  name: string;
  badge: string;
  protocol: Protocol;
  thinkingParameter?: ThinkingParameter;
  endpoint: string;
  imageEndpoint?: string;
  logo: string;
  color?: string;
  channelTag: string;
  note: string;
};

export const channelTemplates: ChannelTemplate[] = [
  {
    id: "oneapi",
    name: "聚合中转网关",
    badge: "OneAPI / NewAPI",
    protocol: "openai",
    endpoint: "",
    logo: "custom",
    color: "#2563eb",
    channelTag: "聚合中转",
    note: "统一接入多家主流模型，兼容标准 OpenAI /v1/chat/completions 协议。",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    badge: "全球聚合",
    protocol: "openai",
    endpoint: "https://openrouter.ai/api/v1",
    logo: "custom",
    color: "#7c3aed",
    channelTag: "聚合中转",
    note: "全球多模型路由网关，按需调度 Claude / GPT / Gemini / Llama。",
  },
  {
    id: "openai-custom",
    name: "OpenAI 官方 / 代理",
    badge: "Responses",
    protocol: "responses",
    endpoint: "https://api.openai.com/v1",
    logo: "openai",
    channelTag: "官方直连",
    note: "支持 OpenAI Responses API 与推理、视觉、工具调用能力。",
  },
  {
    id: "anthropic-custom",
    name: "Anthropic Claude",
    badge: "Messages",
    protocol: "anthropic",
    endpoint: "https://api.anthropic.com/v1",
    logo: "claude",
    color: "#d97757",
    channelTag: "官方直连",
    note: "原生 Anthropic Messages 协议，支持思考链与提示词缓存。",
  },
  {
    id: "google-custom",
    name: "Google Gemini",
    badge: "Gemini API",
    protocol: "google",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    logo: "gemini-color",
    channelTag: "官方直连",
    note: "超长 1M 上下文窗口，原生支持多模态图像与文档解析。",
  },
  {
    id: "deepseek-custom",
    name: "DeepSeek 深度求索",
    badge: "中文模型",
    protocol: "openai",
    endpoint: "https://api.deepseek.com/v1",
    logo: "deepseek",
    color: "#4d6bfe",
    channelTag: "国内直连",
    note: "支持 DeepSeek V3.2 对话与 DeepSeek R1 深度推理。",
  },
  {
    id: "ollama-custom",
    name: "本地 Ollama / vLLM",
    badge: "内网私有",
    protocol: "ollama",
    endpoint: "http://127.0.0.1:11434",
    logo: "custom",
    color: "#059669",
    channelTag: "本地推理",
    note: "内网部署无需 API Key，数据不出域，适合隐私与离线推理。",
  },
];

export { chatEndpoint as endpointPreviewFor } from "../../shared/endpoint";

export type DiscoveredModel = {
  remoteId: string;
  name: string;
  context: number;
  features: string[];
};

export function inferModelSpec(remoteId: string): DiscoveredModel {
  const clean = remoteId.trim();
  const low = clean.toLowerCase();
  const baseName = clean
    .split("/")
    .pop()!
    .replace(/[-_]+/g, " ")
    .replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase());
  const features: string[] = [];
  if (/(?:^|\/)(?:gpt-image|qwen-image|dall-e|wan[\d.]+-(?:t2i|image))/i.test(low))
    return { remoteId: clean, name: baseName, features: ["绘图", "视觉"], context: 128 };
  if (!/reasoner|r1|embed/i.test(low)) features.push("工具");
  if (/gpt-[456]|claude|gemini|vl|vision|omni|grok|mistral|pixtral/i.test(low))
    features.push("视觉");
  if (
    /r1|o3|o4|reason|think|sonnet|opus|gpt-[56]|gemini-(2\.5|3|4|helium)|deepseek|qwen3|glm|m2|grok-4/i.test(
      low,
    )
  )
    features.push("推理");

  const context = /gemini/i.test(low)
    ? 1000
    : /gpt-4\.1/i.test(low)
      ? 1000
      : /gpt-5/i.test(low)
        ? 400
        : /claude|glm|o3|kimi|qwen3|doubao|grok/i.test(low)
          ? 256
          : 128;
  return {
    remoteId: clean,
    name: baseName,
    context,
    features,
  };
}

const introductions: Record<string, string> = {
  openai: "使用 GPT 系列处理日常问答、图像理解、代码编写和复杂推理任务。",
  anthropic: "Claude 系列适合长文写作、代码审查，以及需要多步协作的任务。",
  google: "Gemini 系列可以结合文字、图片和长文档，梳理跨格式的信息。",
  deepseek: "DeepSeek 提供通用对话和深度推理模型，适合编程、数学与数据分析。",
  qwen: "通义千问系列可以处理中文写作、翻译和多轮对话，也支持图像创作。",
  moonshot: "月之暗面的 Kimi 模型适合阅读长篇资料，提炼文档要点和整理摘要。",
  doubao: "豆包系列可处理日常问题、长文档和多模态内容。",
  zhipu: "智谱 GLM 系列面向中文问答、代码生成与多步骤的多轮对话。",
  minimax: "MiniMax M 系列擅长整理复杂需求、拆解编程任务和调用工具。",
  xai: "通过 xAI 接入 Grok 系列，完成多轮对话、逻辑分析和内容创作。",
  mistral: "Mistral 系列提供多语言对话与图像理解，适合跨语言的文档工作。",
  mimo: "小米 MiMo 系列能够辅助编程与推理，适合高频的开发任务。",
  siliconcloud: "硅基流动聚合多种开源模型，为写作、推理和代码场景提供选择。",
  xiaomi: "小米 MiMo 可以帮助推理、编程和写作。",
  other: "已开放的其他对话和绘图模型。",
};
// A relay can publish a regular, a thinking and a dated release under the same name.
// Keep the operator's labels untouched, including when these rows are edited again.
// Only used to disambiguate fixed bindings on the admin services page.
export function displayModels(provider: Pick<Provider, "name" | "models">) {
  const groups = new Map<string, HostedModel[]>();
  for (const m of provider.models) {
    const siblings = groups.get(m.name) ?? [];
    siblings.push(m);
    groups.set(m.name, siblings);
  }
  return provider.models.map((model) => {
    const siblings = groups.get(model.name)!;
    let name = model.name;
    if (siblings.length > 1) {
      const versions = siblings.map((m) => m.remoteId);
      let prefix = versions[0];
      while (prefix && !versions.every((id) => id.startsWith(prefix))) prefix = prefix.slice(0, -1);
      const boundary = versions.includes(prefix)
        ? prefix.length
        : Math.max(0, prefix.lastIndexOf("-") + 1, prefix.lastIndexOf("/") + 1);
      const tail = model.remoteId.slice(boundary).replace(/^[-_/]+/, "");
      const variants: Record<string, string> = {
        thinking: "Thinking",
        highspeed: "高速",
        turbo: "Turbo",
        latest: "Latest",
      };
      const label = Object.hasOwn(variants, tail) ? variants[tail] : tail;
      if (label) {
        name += " · " + label;
      }
    }
    return name === model.name && model.family === provider.name
      ? model
      : { ...model, name, family: provider.name };
  });
}
export function publishedModels(provider: Provider) {
  return displayModels(provider).filter((model) => model.published);
}
export function providerDescription(p: ModelGroup) {
  return (
    (p.models.every((m) => m.image)
      ? "根据文字描述生成图片，或使用已上传的图片进行编辑。"
      : undefined) ??
    introductions[p.id] ??
    introductions[
      (
        { "gemini-color": "google", claude: "anthropic", "doubao-color": "doubao" } as Record<
          string,
          string
        >
      )[p.logo] || p.logo
    ] ??
    "可用模型包括 " + p.models.map((m) => m.name).join("、") + "。"
  );
}
