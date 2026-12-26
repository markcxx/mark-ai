export type CheckMode = "chat" | "tools" | "image";
export type CheckStamp = { ok: boolean; time: number; latency: number; error?: string };
export type ModelChecks = Record<string, Partial<Record<CheckMode, CheckStamp>>>;
export const modeLabels: Record<CheckMode, string> = { chat: "对话", tools: "工具", image: "绘图" };
