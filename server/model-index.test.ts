import { describe, expect, it } from "vitest";
import type { Provider } from "../src/data/providers";
import { makeProvider } from "../tests/upstream";
import { compileModels, orderedTargets } from "./model-index";
import { modelIdentity } from "../shared/model-identity";

function channel(id: string, remotes: string[], priority = 6): Provider {
  const p = makeProvider("https://example.test/v1");
  const name = "中转 · " + id;
  return {
    ...p,
    id,
    name,
    priority,
    models: remotes.map((remoteId) => ({
      ...p.models[0],
      id: id + "/" + remoteId,
      remoteId,
      name: remoteId,
      family: name,
      description: "供应商内部备注",
      tags: ["内部标识"],
      logo: "custom",
    })),
  };
}
describe("厂商目录", () => {
  it.each([
    ["deepseek-v4-1-flash-261017", "deepseek", "DeepSeek V4.1 Flash"],
    ["DeepSeek V4.1 Flash · 高速", "deepseek", "DeepSeek V4.1 Flash"],
    ["通道/deepseek-v4.1-flash-2026-10-17", "deepseek", "DeepSeek V4.1 Flash"],
    ["doubao-seed-1-6-250615", "doubao", "豆包-1.6"],
    ["豆包 2.0 Pro", "doubao", "豆包-2.0 Pro"],
    ["qwen3.8-max-latest", "qwen", "Qwen 3.8 Max"],
    ["gemini-4-hydrogen", "google", "Gemini 4 Hydrogen"],
    ["claude-opus-5-5", "anthropic", "Claude Opus 5.5"],
    ["claude-sonnet-4-5-20251001-thinking", "anthropic", "Claude Sonnet 4.5"],
    ["gpt-6.3-astra", "openai", "GPT-6.3 Astra"],
  ])("识别 %s 的厂商，合并日期或拼写差异", (input, brand, name) => {
    const identity = modelIdentity({ remoteId: input, name: input, logo: "custom" });
    expect([identity.brand.id, identity.name]).toEqual([brand, name]);
  });
  it("压缩路由不进入对话目录，修改展示名也不会混入普通模型的备用渠道", () => {
    const p = channel("api", [
      "gpt-5.6-terra-openai-compact",
      "gpt-5.6-sol-openai-compact",
      "gpt-5.6-sol",
    ]);
    p.models[1].name = "GPT-5.6 Sol";
    const { groups, pools } = compileModels([p]);
    expect(groups.flatMap((g) => g.models.map((m) => m.name))).toEqual(["GPT-5.6 Sol"]);
    expect([...pools.values()][0].routes.map((r) => r.model.remoteId)).toEqual(["gpt-5.6-sol"]);
  });
  it("按模型而非聚合商分类，用户目录不包含渠道元数据", () => {
    const a = channel("centos", ["claude-opus-5-5", "gpt-6.3-astra", "deepseek-v4.1-flash"]);
    const b = channel("relay", ["deepseek-v4-1-flash-261017", "qwen3.8-max", "gpt-6.3-astra"]);
    const { groups, pools, aliases } = compileModels([a, b]);
    expect(groups.map((g) => g.id)).toEqual(["openai", "anthropic", "deepseek", "qwen"]);
    expect(groups.flatMap((g) => g.models)).toHaveLength(4);
    expect(pools.get("deepseek/deepseek-v4.1-flash")?.routes).toHaveLength(2);
    expect(aliases.get(b.models[0].id)).toBe(aliases.get(a.models[2].id));
    expect(JSON.stringify(groups)).not.toMatch(
      /centos|relay|261017|test-only|fixture-token|中转|内部|remoteId|protocol|example.test|endpoint|apiKey|headers|priority|latency/i,
    );
  });
  it("保留产品档位、跨厂商名称和文图接口的边界，屏蔽停用、下架和零权重项", () => {
    const a = channel("a", [
      "qwen3.8-flash",
      "qwen3.8-max",
      "private1",
      "private2",
      "private3",
      "gone",
    ]);
    a.models[2] = { ...a.models[2], name: "同名", manufacturer: "deepseek" };
    a.models[3] = { ...a.models[3], name: "同名", manufacturer: "deepseek", image: true };
    a.models[4] = { ...a.models[4], name: "同名", manufacturer: "openai" };
    a.models[5].published = false;
    const data = compileModels([
      a,
      { ...channel("b", ["qwen3.8-plus"]), enabled: false },
      { ...channel("c", ["grok-4.7"]), weight: 0 },
    ]);
    expect([...data.pools.keys()]).toEqual([
      "qwen/qwen-3.8-flash",
      "qwen/qwen-3.8-max",
      "deepseek/同名",
      "deepseek/image/同名",
      "openai/同名",
    ]);
  });
  it("在同一渠道只分一次权重，同级的不同提供商优先于旧快照", () => {
    const a = channel("a", ["deepseek-v4.1-flash-260102", "deepseek-v4.1-flash-261017"], 9);
    a.weight = 20;
    const b = channel("b", ["deepseek-v4.1-flash"], 9);
    b.weight = 80;
    const c = channel("c", ["deepseek-v4.1-flash"], 1);
    const pool = compileModels([c, b, a]).pools.get("deepseek/deepseek-v4.1-flash")!;
    const order = (random: number, preferred?: string) =>
      orderedTargets(pool, preferred, () => random).map((r) => r.model.id);
    expect(order(0.19)).toEqual([a.models[1].id, b.models[0].id, a.models[0].id, c.models[0].id]);
    expect(order(0.21)[0]).toBe(b.models[0].id);
    expect(order(0.9, c.models[0].id)[0]).toBe(c.models[0].id);
  });
  it("不把长上下文或技能请求降级到能力不足的备用线路", () => {
    const a = channel("a", ["qwen3.8-max"], 9),
      b = channel("b", ["qwen3.8-max"]),
      c = channel("c", ["qwen3.8-max"]);
    b.models[0].features = ["工具"];
    c.models[0].context = 16;
    const pool = compileModels([c, b, a]).pools.get("qwen/qwen-3.8-max")!;
    expect(orderedTargets(pool).map((r) => r.provider.id)).toEqual(["a"]);
  });
});
