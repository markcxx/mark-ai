import { identity } from "./brands";

type Brand = {
  logo: string;
  raster?: "png" | "webp";
  color?: string;
  series: string;
  aliases?: string;
};
const evaluationBrands: Record<string, Brand> = {
  Anthropic: { logo: "claude", color: "#d97757", series: "#cd7659", aliases: "Claude 克劳德" },
  OpenAI: { logo: "openai", series: "#222326", aliases: "ChatGPT GPT" },
  Google: { logo: "gemini-color", series: "#299e58", aliases: "Gemini 谷歌" },
  Meta: { logo: "meta", color: "#1269fb", series: "#1269fb", aliases: "Llama Muse" },
  Kimi: { logo: "moonshot", series: "#1782fa", aliases: "Moonshot 月之暗面" },
  MiniMax: { logo: "minimax", color: "#ec3853", series: "#ec5474", aliases: "海螺" },
  DeepSeek: { logo: "deepseek", color: "#5068ff", series: "#466ff4", aliases: "深度求索" },
  Alibaba: { logo: "qwen", color: "#6755f6", series: "#795de7", aliases: "Qwen 阿里巴巴 通义千问" },
  Xiaomi: { logo: "xiaomimimo", color: "#ff6900", series: "#f48a31", aliases: "小米" },
  "Z.ai": { logo: "zhipu", color: "#3165ff", series: "#4261de", aliases: "智谱 GLM Zhipu" },
  SpaceXAI: { logo: "grok", series: "#6374ab", aliases: "xAI" },
  xAI: { logo: "grok", series: "#6374ab" },
  "ByteDance Seed": { logo: "doubao-color", series: "#18a5bd", aliases: "字节跳动 豆包" },
  InclusionAI: { logo: "ling-color", series: "#3957ec", aliases: "Ling 蚂蚁百灵" },
  StepFun: { logo: "stepfun-color", series: "#376bed", aliases: "阶跃星辰" },
  Amazon: { logo: "aws-color", series: "#dd862f", aliases: "AWS" },
  Tencent: { logo: "hunyuan-color", series: "#1b70e7", aliases: "腾讯 混元 Hunyuan" },
  Baidu: { logo: "wenxin-color", series: "#725be6", aliases: "百度 文心 ERNIE" },
  Upstage: { logo: "upstage-color", series: "#a268dc" },
  Reflection: { logo: "reflection-color", series: "#4e8344" },
  NVIDIA: { logo: "nvidia-color", series: "#69a22c", aliases: "英伟达" },
  Cohere: { logo: "cohere-color", series: "#3a9078" },
  Inception: { logo: "inception", series: "#7769b1" },
  "Liquid AI": { logo: "liquid", series: "#3a7caf" },
  Microsoft: { logo: "microsoft-color", series: "#2194d3", aliases: "微软" },
  "AI21 Labs": { logo: "ai21", color: "#e74f4f", series: "#e74f4f" },
  LongCat: { logo: "longcat-color", series: "#3882ed", aliases: "美团" },
  "Nous Research": { logo: "nousresearch", series: "#68728a" },
  "Reka AI": { logo: "reka", color: "#f57449", series: "#f57449" },
  IBM: { logo: "ibm", color: "#3574ed", series: "#3574ed" },
  "Sapiens AI": { logo: "agnesai", color: "#6556ff", series: "#6556ff" },
  Apodex: { logo: "apodex", raster: "png", series: "#1f7089" },
  Celeris: { logo: "celeris", raster: "png", series: "#647386" },
  "Institute of Foundation Models": {
    logo: "ifm",
    raster: "webp",
    series: "#656277",
    aliases: "IFM",
  },
  "Multiverse Computing": { logo: "multiverse", raster: "png", series: "#ff503e" },
  OpenBMB: { logo: "openbmb-color", series: "#4a62dc", aliases: "MiniCPM 面壁" },
  Sarvam: { logo: "sarvam", series: "#bd6e43" },
  ServiceNow: { logo: "servicenow", raster: "webp", series: "#238f78" },
  Subquadratic: { logo: "subq-color", series: "#df6741", aliases: "SubQ" },
  "Thinking Machines": { logo: "thinkingmachines", raster: "png", series: "#54667e" },
  Mistral: { logo: "mistral", color: "#ef8012", series: "#db852a" },
};
export function evaluationBrand(vendor: string, name = ""): Brand {
  if (Object.hasOwn(evaluationBrands, vendor)) return evaluationBrands[vendor];
  const { logo, color } = identity(name);
  const extra = ["#4384bb", "#9566cc", "#328e99", "#b48450", "#8770b6", "#56996a", "#a76087"];
  return {
    logo,
    color,
    series: color || extra[[...vendor].reduce((a, ch) => a + ch.charCodeAt(0), 0) % extra.length],
  };
}
