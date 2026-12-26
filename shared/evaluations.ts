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
} as const;
export const metricKeys = Object.keys(indices) as Metric[];
export type Metric = keyof typeof indices;
export const smallerIsBetter = (m: Metric) => m === "latency" || m === "answer";
export const unitFor = (m: Metric) =>
  m === "speed" ? "Tokens/s" : smallerIsBetter(m) ? "秒" : "分";
export type EvaluationInfo = {
  date: number;
  version: string;
  count: number;
  metrics: Metric[];
  vendors: string[];
  models: { id: string; name: string; vendor: string }[];
};
export type RankChart = {
  image?: string;
  matches?: { id: string; name: string }[];
  total: number;
  page: number;
  pages: number;
  summary: string;
};
export type RankingPlot = "bars" | "radar" | "scatter";
