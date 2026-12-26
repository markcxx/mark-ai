import { afterEach, describe, expect, it, vi } from "vitest";
import { makeProvider } from "../../tests/upstream";
import type { Target, Route } from "../model-index";
import type { Round } from "./wire";
import { attemptRoutes, UpstreamError } from "./failover";
import { generate } from "./complete";
import { imageBytes } from "./images";
import { verifyModel } from "./model-check";
import { wire } from "./wire";

function target(id: string): Target {
  const provider = { ...makeProvider("https://" + id + ".example.test/v1"), id };
  return {
    provider,
    model: { ...provider.models[0], id: id + "/claude", remoteId: "claude-sonnet-5-5" },
  };
}
const plan = (): Route => ({ ...target("a"), alternatives: [target("b")] });
function round(route: Route): Round {
  return {
    route,
    tools: [{ name: "probe", description: "test", parameters: { type: "object", properties: {} } }],
    messages: [{ role: "user", text: "test" }],
    options: { maxOutput: 2000, stream: true },
  };
}
const stream = (delta: object, finish: string | null = "stop") =>
  new Response(
    "data: " + JSON.stringify({ choices: [{ delta, finish_reason: finish }] }) + "\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
const failure = (error: string, status = 400) =>
  new Response(JSON.stringify({ error }), { status });
const run = (route: Route, signal = new AbortController().signal) =>
  generate(round(route), signal, () => {});
afterEach(() => vi.unstubAllGlobals());

describe("兼容接口与工具定义", () => {
  it("tool_schema 不触发无效重试，管理员得到协议提示，不转发原始错误", async () => {
    const fetcher = vi.fn(async () =>
      failure("capability_rejected: tool_schema. internal detail include_usage"),
    );
    vi.stubGlobal("fetch", fetcher);
    await expect(verifyModel(target("a"), "tools", new AbortController().signal)).rejects.toThrow(
      /tool_schema.*Anthropic Messages/,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(run(target("a"))).rejects.toMatchObject({
      issue: "tool_schema",
      message: expect.not.stringContaining("internal"),
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("上游回显配置时不因为正常参数出现在错误体中就重发请求", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { message: "invalid temperature" },
            request: { stream_options: { include_usage: true } },
          }),
          { status: 400 },
        ),
    );
    vi.stubGlobal("fetch", fetcher);
    await expect(run(target("a"))).rejects.toMatchObject({ upstreamStatus: 400, issue: undefined });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("同一工具在 Claude 原生路由使用 input_schema，不混用兼容字段", () => {
    const t = target("a");
    t.provider.protocol = "anthropic";
    const { url, body } = wire(round(t));
    expect(url).toBe("https://a.example.test/v1/messages");
    expect(body.tools).toMatchObject([
      { name: "probe", input_schema: { type: "object", properties: {} } },
    ]);
    expect(body).not.toHaveProperty("stream_options");
  });
  it("只有流式用量不兼容时才移除统计字段，保留工具", async () => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return bodies.length === 1
        ? failure("Unsupported parameter: stream_options.include_usage")
        : stream({ content: "done" });
    });
    expect((await run(target("a"))).content).toBe("done");
    expect(bodies).toHaveLength(2);
    expect(bodies[0].stream_options).toEqual({ include_usage: true });
    expect(bodies[1]).not.toHaveProperty("stream_options");
    expect(bodies[1].tools).toEqual(bodies[0].tools);
  });
  it("工具测试要求真实调用和随机返回值，不能把普通正文算作通过", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(stream({ content: "42" }))
      .mockResolvedValueOnce(
        stream(
          {
            tool_calls: [
              {
                index: 0,
                id: "test-id",
                type: "function",
                function: { name: "read_marker", arguments: '{"slot":"A"}' },
              },
            ],
          },
          "tool_calls",
        ),
      )
      .mockResolvedValueOnce(stream({ content: "not the result" }));
    vi.stubGlobal("fetch", fetcher);
    const test = () => verifyModel(target("a"), "tools", new AbortController().signal);
    await expect(test()).rejects.toThrow(/没有按要求调用/);
    await expect(test()).rejects.toThrow(/未能读回/);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
  it("Kimi K2.7 Code 不发送拒收的温度与采样参数", () => {
    const r = round(target("a"));
    r.route.model.remoteId = "kimi-k2.7-code";
    r.options.temperature = 0.7;
    r.options.topP = 1;
    expect(wire(r).body).not.toHaveProperty("temperature");
    expect(wire(r).body).not.toHaveProperty("top_p");
  });
});

describe("同名模型的候选渠道", () => {
  it.each([401, 403, 404, 408, 429, 500, 503])(
    "状态 %i 在首段输出前才可以切换，成功后固定渠道",
    async (status) => {
      const calls: string[] = [];
      const route = plan();
      vi.stubGlobal("fetch", async (url: string) => {
        calls.push(new URL(url).hostname[0]);
        return calls.length === 1 ? failure("failed", status) : stream({ content: "ok" });
      });
      await run(route);
      expect(route.provider.id).toBe("b");
      await run(route);
      expect(calls).toEqual(["a", "b", "b"]);
    },
  );
  it("拒绝工具定义时保留工具，改用另一个已配置协议", async () => {
    const route = plan();
    route.alternatives![0].provider.protocol = "anthropic";
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(failure("capability_rejected: tool_schema"))
      .mockResolvedValueOnce(
        new Response(
          "data: " +
            JSON.stringify({
              type: "content_block_delta",
              index: 0,
              delta: { type: "text_delta", text: "答复" },
            }) +
            "\n\ndata: " +
            JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn" } }) +
            "\n\n",
          { headers: { "content-type": "text/event-stream" } },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    expect((await run(route)).content).toBe("答复");
    const [url, options] = fetcher.mock.calls[1];
    expect(url).toBe("https://b.example.test/v1/messages");
    expect(JSON.parse(options.body).tools[0].input_schema).toBeDefined();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([{ content: "partial" }, { reasoning_content: "reasoning" }])(
    "已输出 %j 后中断，禁止拼接",
    async (delta) => {
      const fetcher = vi.fn(async () => stream(delta, null));
      vi.stubGlobal("fetch", fetcher);
      await expect(run(plan())).rejects.toThrow("content" in delta ? /提前结束/ : /完整正文/);
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );
  it("第一轮已产生工具调用，第二轮不能把工具结果转给别的渠道", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        stream(
          {
            tool_calls: [
              {
                id: "tool-id",
                index: 0,
                type: "function",
                function: { name: "probe", arguments: "{}" },
              },
            ],
          },
          "tool_calls",
        ),
      )
      .mockResolvedValueOnce(failure("failed", 503));
    vi.stubGlobal("fetch", fetcher);
    const route = plan();
    expect((await run(route)).calls).toHaveLength(1);
    await expect(run(route)).rejects.toMatchObject({ upstreamStatus: 503 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("绘图在网关返回 503 时，即使配置了重试或备用密钥也不重复请求", async () => {
    const r = plan();
    r.provider.retries = "2";
    r.provider.backupKeys = ["fixture-spare"];
    r.model.image = true;
    const fetcher = vi.fn(async () => failure("unknown upstream state", 503));
    vi.stubGlobal("fetch", fetcher);
    await expect(
      imageBytes(r, "circle", undefined, new AbortController().signal),
    ).rejects.toMatchObject({ upstreamStatus: 503 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("取消后不尝试下一个渠道", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn(async () => {
      controller.abort();
      return failure("failed", 503);
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(run(plan(), controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("一般参数错误、上下文过长和已接收的绘图不重复发送", async () => {
    for (const [status, image] of [
      [400, false],
      [413, false],
      [422, false],
      [503, true],
    ] as const) {
      const r = plan();
      r.model.image = image;
      const test = vi.fn(async () => {
        throw new UpstreamError(status, "failed");
      });
      await expect(attemptRoutes(r, new AbortController().signal, test)).rejects.toThrow("failed");
      expect(test).toHaveBeenCalledTimes(1);
    }
  });
});
