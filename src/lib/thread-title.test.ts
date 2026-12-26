import { expect, it } from "vitest";
import { initialTitle, normalizeTitle, titlePrompt } from "./thread-title";

it("normalizes generated headings and ignores formatting-only output", () => {
  expect(normalizeTitle("## 标题：**收集反馈**。\n解释")).toBe("收集反馈");
  expect(normalizeTitle("**")).toBe("");
  expect(normalizeTitle("<think>")).toBe("");
  expect(normalizeTitle("🚲".repeat(80))).toBe("🚲".repeat(60));
});

it("uses filenames for attachment-only messages without including storage paths", () => {
  const f = {
    id: "f",
    name: "调研总结.pdf",
    url: "/api/files/private",
    kind: "pdf" as const,
    createdAt: 0,
    origin: "upload" as const,
    size: "3 KB",
  };
  const prompt = "请帮我看看这些附件。";
  expect(initialTitle(prompt, [f])).toBe(f.name);
  expect(titlePrompt({ files: [f], prompt })).toBe("附件名：" + f.name);
});
