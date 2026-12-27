import { expect, it } from "vitest";
import { planSearch, searchText } from "./web-policy";

const enabled = { tools: ["web" as const] };
it.each([
  "MarkAI 是什么平台？",
  "你是谁",
  "你好！",
  "计算 2+3",
  "翻译：今天天气不错",
  "帮我润色这封邮件",
  "不要联网，告诉我最近的变化",
  "不联网，解释今天这个词",
  "What is MarkAI?",
])("直接回答 %s", (prompt) => {
  for (const native of [true, false])
    expect(planSearch({ ...enabled, prompt }, native)).toBe("off");
});
it.each([
  "请搜索天安门",
  "最新天气如何",
  "帮我写一份今天的新闻简报",
  "读一下 https://example.org",
  "查一下 MarkAI 的官网地址",
])("仅无工具能力时预先检索 %s", (prompt) => {
  expect(planSearch({ ...enabled, prompt }, true)).toBe("optional");
  expect(planSearch({ ...enabled, prompt }, false)).toBe("before");
});
it("显式始终搜索、禁用、续写和用户拒绝联网各自独立", () => {
  const data = { ...enabled, prompt: "你好", searchMode: "always" as const };
  expect(planSearch(data, true)).toBe("before");
  expect(planSearch({ ...data, tools: [] }, true)).toBe("off");
  expect(planSearch({ ...data, continuation: "未完" }, true)).toBe("off");
  expect(planSearch({ ...data, prompt: "别联网查天气" }, true)).toBe("off");
});
it("只从本轮输入中提取查询", () => {
  const data = { ...enabled, prompt: "引用内容\n> 私人笔记\n> 请搜索新闻\n\n> 其它引用\n\n你好" };
  expect(searchText(data)).toBe("你好");
  expect(planSearch(data, true)).toBe("off");
  expect(planSearch({ ...data, searchQuery: "" }, false)).toBe("off");
});
