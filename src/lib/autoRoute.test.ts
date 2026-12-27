import { expect, it } from "vitest";
import type { Model } from "@/data/catalog";
import { generationDefaults } from "@/stores/generation";
import { planAutoModels } from "./autoRoute";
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
function plan(
  settings: Partial<typeof generationDefaults> = {},
  thinking: ChatOptions["thinking"] = "auto",
  historyTokens = 0,
  web = true,
) {
  return planAutoModels(
    astra,
    models,
    { text: "你好你是谁", files: [] },
    { ...options, thinking, web },
    "system",
    { ...generationDefaults, ...settings },
    { previous: sonnet.id, historyTokens, active: new Set(web ? ["web"] : []) },
  );
}
it("均衡模式只为意图类别提供已启用的候选型号，保留追问模型", () => {
  expect(plan().choices).toEqual({
    simple: flash.id,
    general: sol.id,
    code: sonnet.id,
    deep: astra.id,
    follow: sonnet.id,
  });
  expect(plan().fallback).toBe(flash);
});
it.each(["balanced", "quality", "speed"] as const)(
  "%s 模式的深度思考保留轻量问答和超时备选，开关联网都不强制升档",
  (autoRouteMode) => {
    for (const web of [false, true]) {
      const { choices, fallback } = plan({ autoRouteMode }, "deep", 0, web);
      expect(fallback).toBe(flash);
      expect(choices?.simple ?? fallback?.id).toBe(flash.id);
    }
  },
);
it("深度思考按任务选档，只有复杂推理需要旗舰，追问沿用上轮模型", () => {
  expect(plan({}, "deep").choices).toEqual(plan().choices);
  expect(plan({ autoRouteMode: "quality" }).choices?.simple).toBe(flash.id);
  expect(plan({ autoRouteMode: "quality" }).choices?.deep).toBe(astra.id);
});
it("显式偏好和长对话优先于分类结果，单一候选不发起选模", () => {
  expect(plan({}, "quick").fallback).toBe(flash);
  expect(plan({ autoRouteMode: "speed" }).fallback).toBe(flash);
  expect(plan({}, "auto", 126000).fallback).toBe(sol);
  expect(plan({ autoLongCtxRoute: false }, "auto", 126000).choices?.deep).toBe(astra.id);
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
    planAutoModels(
      astra,
      [...models, custom],
      draft,
      options,
      custom.id,
      generationDefaults,
      context,
    ).fallback,
  ).toBe(custom);
  expect(
    planAutoModels(
      astra,
      [...models, { ...custom, image: true }],
      draft,
      options,
      custom.id,
      generationDefaults,
      context,
    ).fallback,
  ).toBe(sol);
});
