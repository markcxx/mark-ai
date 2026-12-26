import type { Model } from "@/data/catalog";

// Search the public vocabulary, including the product and company names that
// people commonly use interchangeably. Channel identifiers stay on the server.
const synonyms: Record<string, string> = {
  openai: "OpenAI ChatGPT",
  anthropic: "Claude 克劳德",
  google: "Google 谷歌 Gemini",
  deepseek: "DeepSeek 深度求索",
  qwen: "通义千问 阿里巴巴 Qwen",
  doubao: "豆包 字节跳动 Doubao",
  zhipu: "智谱 Zhipu GLM",
  moonshot: "月之暗面 Moonshot Kimi",
  xai: "Grok xAI",
};
function normalize(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\bv(?=\d)/g, "")
    .replace(/[^\p{L}\p{N}+]/gu, "");
}
export function matchesModel(model: Model, query: string) {
  if (!query.trim()) return true;
  const haystack = [
    model.name,
    model.family,
    model.id,
    Object.hasOwn(synonyms, model.id.split("/")[0]) ? synonyms[model.id.split("/")[0]] : "",
    ...model.features,
  ].map((t) => normalize(t || ""));
  return query
    .trim()
    .split(/\s+/)
    .every((term) => haystack.some((s) => s.includes(normalize(term))));
}
