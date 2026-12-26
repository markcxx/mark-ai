export const indices = {
  intelligence: "综合智能",
  coding: "编程",
  agentic: "工具与决策",
  engineering: "工程",
  strategy: "战略运营",
  finance: "财务会计",
  economics: "经济学",
  legal: "法律",
  healthcare: "医疗",
  speed: "输出速度",
  latency: "首字响应",
  answer: "首个回答 Token",
  price: "综合参考价",
  inputPrice: "输入价格",
  outputPrice: "输出价格",
} as const;
export const metricKeys = Object.keys(indices) as Metric[];
export type Metric = keyof typeof indices;
export const capabilityAxes: Metric[] = [
  "engineering",
  "strategy",
  "finance",
  "economics",
  "legal",
  "healthcare",
];
export const indexAxes: Metric[] = ["intelligence", "coding", "agentic"];
export const efficiencyAxes: Metric[] = [
  "speed",
  "latency",
  "answer",
  "price",
  "inputPrice",
  "outputPrice",
];
export const priceMetric = (m: Metric) =>
  m === "price" || m === "inputPrice" || m === "outputPrice";
export const smallerIsBetter = (m: Metric) => m === "latency" || m === "answer" || priceMetric(m);
export const unitFor = (m: Metric) =>
  m === "speed"
    ? "Tokens/s"
    : priceMetric(m)
      ? "美元 / 百万 Tokens"
      : smallerIsBetter(m)
        ? "秒"
        : "分";
export const metricHint = (m: Metric) => {
  if (m === "price") return "按输入与输出 3∶1 估算，每百万 Tokens 的美元参考价，越低越好。";
  if (priceMetric(m)) return "每百万 Tokens 的美元参考价，越低越好。";
  if (m === "speed") return "每秒平均输出 Token 数，越高越好。";
  if (m === "answer") return "从请求发出至首个回答 Token 的平均秒数，越低越好。";
  if (m === "latency") return "从请求发出至首个 Token 的平均秒数，越低越好。";
  return "指数得分越高越好。";
};
export type EvaluationName = { id: string; name: string; vendor: string };
export type EvaluationInfo = {
  date: number;
  version: string;
  count: number;
  metrics: Metric[];
  vendors: string[];
  models: EvaluationName[];
};
export type RankChart = {
  image?: string;
  canvasWidth?: number;
  matches?: { id: string; name: string }[];
  // Interaction targets use normalized image coordinates only. Raw scores stay server-side.
  targets?: { id: string; name: string; x: number; y: number; w: number; h: number }[];
  total: number;
  page: number;
  pages: number;
  summary: string;
};
export const plotTypes = [
  "bars",
  "list",
  "radar",
  "scatter",
  "leaders",
  "vendors",
  "share",
  "histogram",
  "matrix",
  "grouped",
] as const;
export type RankingPlot = (typeof plotTypes)[number];
