import { describe, expect, it } from "vitest";
import { firstPreview } from "./visualization/snippets";
import { completeFences, isOpenCode } from "./fences";
import { plainText } from "./answerText";
describe("Markdown 中的预览", () => {
  it("短围栏不能闭合长围栏，示例不自动打开", () => {
    const text =
      "~~~~markdown\n~~~html\n<h1>示例</h1>\n~~~\n~~~~\n  \x60\x60\x60Mermaid title='图'\r\nflowchart LR\r\n  \x60\x60\x60\x60";
    expect(Array.from(completeFences(text))).toHaveLength(2);
    expect(firstPreview([{ kind: "markdown", text }])).toEqual({
      type: "visual",
      text: "flowchart LR",
      language: "mermaid",
    });
  });
  it("流式图表等到结束，复制保留代码内格式", () => {
    const text = "~~~echarts\n**字面量**\n";
    expect(firstPreview([{ kind: "markdown", text }])).toBeNull();
    expect(isOpenCode(text, 0, text.length)).toBe(true);
    expect(isOpenCode(text + "~~~", 0, text.length + 3)).toBe(false);
    expect(plainText(text + "~~~\n**正文**")).toEqual("**字面量**\n正文");
  });
});
