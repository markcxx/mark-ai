import { describe, it, expect } from "vitest";
import { estimateTokens, fitSummary, historyForSummary } from "./context";

const history = (n: number) =>
  Array.from({ length: n }, () => [
    { role: "user" as const, text: "问".repeat(40) },
    { role: "assistant" as const, text: "答".repeat(60) },
  ]).flat();

describe("预估与历史处理", () => {
  it("短对话不会因为消息条数被丢弃", () => {
    expect(historyForSummary(history(101), 50, 128000, 80)).toBe(0);
  });
  it("当前输入和系统指令也参与计算，完整保留最新的一轮", () => {
    expect(historyForSummary(history(4), 399, 1000, 80)).toBe(0);
    expect(historyForSummary(history(4), 400, 1000, 80)).toBe(6);
    expect(historyForSummary(history(1), 3000, 1000, 80)).toBe(0);
    const mixed = history(5);
    mixed[2].text = "长".repeat(600);
    expect(historyForSummary(mixed, 20, 1000, 80)).toBe(4);
  });
  it("摘要模型的预算按字符区分且不会切断代理对", () => {
    const text = "昨天😀this";
    expect(estimateTokens(text)).toBe(5);
    expect(fitSummary(text, 5)).toBe(text);
    expect(fitSummary(text, 3)).toBe("😀this");
    expect(fitSummary(text, 2)).toBe("this");
  });
});
