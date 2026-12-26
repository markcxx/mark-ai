import { expect, it } from "vitest";
import { speechPhrases } from "./speechText";
it("朗读按设置略过不同标记的代码块和引用编号", () => {
  const source =
    "你好[2](#ref-abc)\n~~~ts\nconst foo = 5\n~~~\n\x60\x60\x60\x60js\nconsole.log(3)\n\x60\x60\x60\x60\n结尾。";
  expect(speechPhrases(source, true)).toEqual(["你好\n结尾。"]);
  expect(speechPhrases(source, false).join("")).toContain("const foo = 5");
});
it("长段落不拆开 emoji", () => {
  const text = "🎧".repeat(750);
  const parts = speechPhrases(text, false);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.join("")).toBe(text);
  expect(parts.every((p) => /^🎧+$/u.test(p))).toBe(true);
});
