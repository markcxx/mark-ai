import { afterEach, describe, expect, it, vi } from "vitest";
import { makeProvider } from "../../tests/upstream";
import type { Protocol } from "../../src/data/providers";
import { wire, type Round } from "./wire";
import { generate } from "./complete";

const sample = (protocol: Protocol, id = "test", stream = true): Round => {
  const provider = makeProvider("https://example.test/v1");
  provider.protocol = protocol;
  const model = { ...provider.models[0], remoteId: id };
  return {
    route: { model, provider },
    messages: [
      { role: "system", text: "中文" },
      { role: "user", text: "帮我计算" },
    ],
    options: { stream, maxOutput: 8192, thinking: "deep", effort: "high", temperature: 0.5 },
    tools: [
      {
        name: "calculator",
        description: "计算",
        parameters: { type: "object", properties: { x: { type: "number" } } },
      },
    ],
  };
};
afterEach(() => vi.unstubAllGlobals());
async function receive(round: Round, ...packets: object[]) {
  const stream = round.options.stream;
  const ollama = round.route.provider.protocol === "ollama";
  const body = stream
    ? packets.map((p) => (ollama ? "" : "data: ") + JSON.stringify(p)).join("\r\n\r\n")
    : JSON.stringify(packets[0]);
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(body, {
        headers: {
          "content-type": stream
            ? ollama
              ? "application/x-ndjson"
              : "text/event-stream"
            : "application/json",
        },
      }),
  );
  const events: unknown[] = [];
  const result = await generate(round, new AbortController().signal, (e) => events.push(e));
  expect(JSON.stringify(events)).not.toContain("opaque");
  if (result.calls.length) {
    round.messages.push({
      role: "assistant",
      calls: result.calls,
      text: result.content,
      reasoning: result.reasoning,
      replay: result.replay,
    });
    round.messages.push({
      role: "tool",
      name: "calculator",
      callId: result.calls[0].id,
      text: "16",
    });
  }
  return { result, next: wire(round).body };
}
describe("思考模式", () => {
  it("兼容渠道的参数明确选择或自动识别", () => {
    const r = sample("openai", "gpt-6.3-astra");
    expect(wire(r).body).toMatchObject({ reasoning_effort: "high", max_completion_tokens: 8192 });
    r.options.thinking = "quick";
    expect(wire(r).body.reasoning_effort).toBe("low");
    r.route.provider.thinkingParameter = "enable_thinking";
    expect(wire(r).body.enable_thinking).toBe(false);
    expect(wire(r).body.reasoning_effort).toBeUndefined();
    r.route.provider.thinkingParameter = "omit";
    expect(wire(r).body.enable_thinking).toBeUndefined();
    r.route.provider.thinkingParameter = "auto";
    r.route.provider.endpoint = "https://dashscope.aliyuncs.com/compatible-mode/v1";
    r.route.model.remoteId = "qwen3.8-flash";
    expect(wire(r).body.enable_thinking).toBe(false);
  });
  it("旧版预算、Claude 自适应、Gemini 和 Ollama 不混用参数", () => {
    const r = sample("anthropic", "claude-sonnet-4-5");
    expect(wire(r).body.thinking).toEqual({ type: "enabled", budget_tokens: 4915 });
    r.options.maxOutput = 1024;
    expect(() => wire(r)).toThrow(/最大输出/);
    r.route.model.remoteId = "claude-opus-4-7";
    expect(wire(r).body).toMatchObject({
      thinking: { type: "adaptive" },
      output_config: { effort: "high" },
    });
    expect(wire(r).body.temperature).toBeUndefined();
    const g = sample("google", "gemini-2.5-flash");
    g.options.thinking = "quick";
    expect(wire(g).body.generationConfig).toMatchObject({ thinkingConfig: { thinkingBudget: 0 } });
    const native = sample("google", "gemini-3-pro-preview");
    expect(wire(native).body.generationConfig).toMatchObject({
      thinkingConfig: { thinkingLevel: "high" },
    });
    expect(wire(sample("ollama")).body.think).toBe(true);
  });
});
describe("流式技能上下文", () => {
  it("Anthropic 保留服务端签名与分段工具参数", async () => {
    const { result, next } = await receive(
      sample("anthropic", "claude-sonnet-5-5"),
      { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
      { type: "content_block_delta", index: 0, delta: { thinking: "推理摘要" } },
      { type: "content_block_delta", index: 0, delta: { signature: "opaque" } },
      {
        type: "content_block_start",
        index: 1,
        content_block: { type: "tool_use", name: "calculator", id: "call", input: {} },
      },
      { type: "content_block_delta", index: 1, delta: { partial_json: '{"x":' } },
      { type: "content_block_delta", index: 1, delta: { partial_json: "4}" } },
      { type: "message_delta", delta: { stop_reason: "tool_use" } },
    );
    expect(result.calls[0].args).toBe('{"x":4}');
    expect(next.messages).toMatchObject([
      { role: "user" },
      {
        role: "assistant",
        content: [
          { type: "thinking", signature: "opaque" },
          { type: "tool_use", input: { x: 4 } },
        ],
      },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "call" }] },
    ]);
  });
  it("Gemini 按原有位置回传签名并统计输出用量", async () => {
    const { next, result } = await receive(sample("google", "gemini-3-pro"), {
      candidates: [
        {
          content: {
            parts: [
              { text: "摘要", thought: true },
              { functionCall: { name: "calculator", args: { x: 4 } }, thoughtSignature: "opaque" },
            ],
          },
          finishReason: "STOP",
        },
      ],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 5 },
    });
    expect(result).toMatchObject({ input: 10, output: 8, reasoning: "摘要", content: "" });
    expect(next.contents).toMatchObject([
      { role: "user" },
      { role: "model", parts: [{ thought: true }, { thoughtSignature: "opaque" }] },
      { role: "user", parts: [{ functionResponse: { name: "calculator" } }] },
    ]);
  });
  it("Responses 的输出只展示一次，保留工具调用前序信息", async () => {
    const fn = { type: "function_call", call_id: "fn", name: "calculator", arguments: '{"x":4}' };
    const summary = { type: "reasoning", encrypted_content: "opaque", summary: [{ text: "摘要" }] };
    const msg = {
      type: "message",
      role: "assistant",
      content: [{ type: "output_text", text: "正文" }],
    };
    const output = [summary, msg, fn];
    const { result, next } = await receive(
      sample("responses", "gpt-5.4"),
      { type: "response.reasoning_summary_text.delta", delta: "摘要" },
      { type: "response.output_text.delta", delta: "正文" },
      { type: "response.output_item.added", item: { ...fn, arguments: "" }, output_index: 2 },
      { type: "response.function_call_arguments.delta", output_index: 2, delta: '{"x":4}' },
      { type: "response.output_item.done", output_index: 2, item: fn },
      {
        type: "response.completed",
        response: { output, usage: { input_tokens: 32, output_tokens: 12 } },
      },
    );
    expect(result).toMatchObject({
      content: "正文",
      reasoning: "摘要",
      input: 32,
      output: 12,
      calls: [{ id: "fn", args: fn.arguments }],
    });
    expect(next.input).toMatchObject([
      { role: "user" },
      ...output,
      { type: "function_call_output", call_id: "fn", output: "16" },
    ]);
    const direct = await receive(sample("responses", "gpt-5.4", false), {
      output: [summary, msg],
      status: "completed",
    });
    expect(direct.result).toMatchObject({ content: "正文", reasoning: "摘要" });
  });
  it("Ollama 兼容增量文本、结构化思考与 NDJSON 终止标志", async () => {
    const { result } = await receive(
      sample("ollama"),
      { message: { thinking: "摘要" } },
      { message: { content: "已经" } },
      { message: { content: "完成" }, done: true, eval_count: 2, prompt_eval_count: 10 },
    );
    expect(result).toMatchObject({ reasoning: "摘要", content: "已经完成", input: 10, output: 2 });
  });
});
