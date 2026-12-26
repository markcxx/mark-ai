import { describe, expect, it } from "vitest";
import { commandAt, consumeCommands, replaceCommand } from "./commands";
import type { ChatOptions, ToolId } from "./types";
const options: ChatOptions = { modelId: "p/m", web: false, thinking: "auto", tools: [] };
const available = {
  installed: ["web", "calculator"] as ToolId[],
  custom: [{ id: "u1", name: "编辑", command: "proof", prompt: "", description: "" }],
};
describe("输入框快捷指令", () => {
  it("修改光标附近的命令，保留后文和光标位置", () => {
    const text = "请 @哈分析这张图";
    const range = commandAt(text, 4)!;
    expect(range.trigger).toBe("@");
    expect(replaceCommand(text, range, "@哈基米")).toEqual({
      text: "请 @哈基米 分析这张图",
      caret: 7,
    });
    expect(replaceCommand("使用 /web 了解", commandAt("使用 /web 了解", 7)!)).toEqual({
      text: "使用 了解",
      caret: 3,
    });
  });
  it("允许连续粘贴已安装的指令，同一技能不重复加载", () => {
    const result = consumeCommands(
      "/web /proof /calculator /calculator 帮我算一下",
      options,
      available,
    );
    expect(result.text).toBe("帮我算一下");
    expect(result.options).toMatchObject({
      web: true,
      searchMode: "always",
      personal: ["u1"],
      tools: ["calculator"],
    });
    expect(options.tools).toEqual([]);
  });
  it("不改邮箱、路径、网址、未安装的技能", () => {
    for (const text of ["a@b.com", "https://test.com/web", "/web/v1", "普通文本", "/draw 画图"]) {
      expect(commandAt(text, text.length)).toBeNull();
      expect(consumeCommands(text, options, available).text).toBe(text);
    }
  });
});
