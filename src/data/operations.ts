import type { Usage } from "@/lib/api";
export const measures = [
  { key: "requests", title: "模型请求", unit: "次" },
  { key: "tokens", title: "输入与输出", unit: " Tokens" },
  { key: "chats", title: "对话请求", unit: "次" },
  { key: "files", title: "新增文件", unit: "份" },
] as const;
export type Measure = (typeof measures)[number]["key"];
export type OverviewData = {
  rows: Pick<Usage, "kind" | "input" | "output" | "time">[];
  users: number;
  created: number[];
  files: number;
  bytes: number;
  threads: number;
};
export function historyFor(data: OverviewData, days: number, today = new Date()) {
  const items = Array.from({ length: days }, (_, index) => ({
    time: new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - days + index + 1,
    ).getTime(),
    requests: 0,
    tokens: 0,
    chats: 0,
    files: 0,
  }));
  const dates = new Map(items.map((d) => [d.time, d]));
  const onDay = (ms: number) => dates.get(new Date(ms).setHours(0, 0, 0, 0));
  for (const item of data.rows) {
    const d = onDay(item.time);
    if (d) {
      d.requests++;
      d.tokens += item.input + item.output;
      if (item.kind === "chat") d.chats++;
    }
  }
  for (const day of data.created) {
    const d = onDay(day);
    if (d) d.files++;
  }
  return items;
}
