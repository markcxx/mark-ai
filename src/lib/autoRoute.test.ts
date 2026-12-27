import { expect, it } from "vitest";
import type { Model } from "@/data/catalog";
import { generationDefaults } from "@/stores/generation";
import { chooseAutoModel } from "./autoRoute";
import type { ChatOptions, Draft, ToolId } from "./types";

function model(name: string, context = 128, features = ["工具", "推理"]): Model {
  return {
    id: "vendor/" + name,
    name,
    family: "test",
    logo: "",
    context,
    features,
    description: "",
  };
}
const astra = model("GPT-6.3 Astra");
const sol = model("GPT-6.2 Sol", 1050, ["视觉", "工具", "推理"]);
const sonnet = model("Claude Sonnet 5.5");
const flash = model("DeepSeek V4.1 Flash");
const models = [
  astra,
  model("Codex Auto Review"),
  model("GPT-5.6 Sol Compact"),
  sol,
  sonnet,
  model("Mini", 32, []),
  model("Gemini 4 Neon"),
  model("MiniMax M3"),
  flash,
];
const options: ChatOptions = {
  modelId: astra.id,
  thinking: "auto",
  autoModel: true,
  web: true,
  tools: [],
};
function pick(
  text: string,
  apply: Partial<ChatOptions> = {},
  settings: Partial<typeof generationDefaults> = {},
  previous?: string,
  historyTokens = 0,
) {
  return chooseAutoModel(
    astra,
    models,
    { text, files: [] },
    { ...options, ...apply },
    "system",
    { ...generationDefaults, ...settings },
    { historyTokens, previous, active: new Set(["web"]) },
  );
}
it("均衡根据提问类型与工具能力选模，保留追问上下文", () => {
  expect(pick("MarkAI 是什么平台")).toBe(flash);
  expect(pick("请帮我准备一份下季度新产品推广计划，目标受众为大学生。")).toBe(sol);
  expect(pick("帮我重构 React 组件")).toBe(sonnet);
  expect(pick("设计一个分布式订单系统")).toBe(astra);
  expect(pick("继续", {}, {}, sonnet.id)).toBe(sonnet);
  expect(pick("继续", {}, {}, "unavailable")).toBe(flash);
});
it("显式偏好、深度思考和长对话优先匹配", () => {
  expect(pick("简单问答", {}, { autoRouteMode: "quality" })).toBe(astra);
  expect(pick("普通对话", { thinking: "deep" })).toBe(astra);
  expect(pick("证明这个结论", { thinking: "quick" })).toBe(flash);
  expect(pick("证明这个结论", {}, { autoRouteMode: "speed" })).toBe(flash);
  expect(pick("证明这个结论", {}, {}, astra.id, 126000)).toBe(sol);
  expect(pick("证明这个结论", {}, { autoLongCtxRoute: false }, astra.id, 126000)).toBe(astra);
});
it("图片使用支持视觉的绑定，不能自动选中绘图专用型号", () => {
  const custom = model("Vision", 64, ["工具", "视觉"]);
  const draft: Draft = {
    text: "看图",
    files: [
      { id: "id", name: "image.png", kind: "image", size: "4KB", origin: "upload", createdAt: 0 },
    ],
  };
  const context = { active: new Set<ToolId>(), historyTokens: 0 };
  expect(
    chooseAutoModel(
      astra,
      [...models, custom],
      draft,
      options,
      custom.id,
      generationDefaults,
      context,
    ),
  ).toBe(custom);
  expect(
    chooseAutoModel(
      astra,
      [...models, { ...custom, image: true }],
      draft,
      options,
      custom.id,
      generationDefaults,
      context,
    ),
  ).toBe(sol);
});
