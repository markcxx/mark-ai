import { randomInt } from "node:crypto";
import type { CheckMode } from "../../shared/model-checks";
import { ensure, RequestError } from "../errors";
import type { Target } from "../model-index";
import { generate } from "./complete";
import { UpstreamError } from "./failover";
import { imageBytes } from "./images";
import type { FunctionSpec, Message } from "./wire";

const lookup: FunctionSpec = {
  name: "read_marker",
  description: "Look up a one-time marker for this request.",
  parameters: {
    type: "object",
    properties: { slot: { type: "string" } },
    required: ["slot"],
    additionalProperties: false,
  },
};
const sampling = {
  maxOutput: 4096,
  thinking: "auto" as const,
  stream: true,
  temperature: 0.7,
  topP: 1,
  frequencyPenalty: 0,
  presencePenalty: 0,
};

// A positive check requires a usable response, not a model list or HTTP 200.
// Tool checks never execute code or external actions and use a fresh challenge.
export async function verifyModel(route: Target, mode: CheckMode, signal: AbortSignal) {
  ensure(!!route.model.image === (mode === "image"), "测试类型与模型能力不匹配");
  if (mode === "image") {
    const { bytes } = await imageBytes(
      route,
      "白色背景中央一枚简约的蓝色圆形，无文字。",
      undefined,
      signal,
    );
    const { default: sharp } = await import("sharp");
    await sharp(bytes).resize(2, 2).raw().toBuffer();
    return;
  }
  if (mode === "chat") {
    const result = await generate(
      {
        route,
        options: sampling,
        messages: [{ role: "user", text: "Reply only with the number 42." }],
      },
      signal,
      () => {},
    );
    ensure(
      result.content.includes("42") && !result.calls.length,
      "模型没有按要求返回测试结果",
      502,
    );
    return;
  }
  const messages: Message[] = [
    {
      role: "system",
      text: "Call read_marker exactly once when no result exists. If a tool result exists, copy the returned number as your final answer. Never call twice.",
    },
    {
      role: "user",
      text: "Use the read_marker function to look up the number in slot A. Only the tool knows the number.",
    },
  ];
  const generateTurn = () =>
    generate({ route, messages, options: sampling, tools: [lookup] }, signal, () => {});
  try {
    const first = await generateTurn();
    const call = first.calls[0];
    let slot: unknown;
    try {
      slot = call && JSON.parse(call.args)?.slot;
    } catch {
      /* report the invalid argument below */
    }
    ensure(
      first.calls.length === 1 && call?.name === lookup.name,
      "模型没有按要求调用测试工具，请检查工具能力",
      502,
    );
    ensure(slot === "A", "模型返回的工具参数无法使用", 502);
    const marker = randomInt(100000, 1000000).toString();
    messages.push(
      {
        role: "assistant",
        text: first.content,
        calls: first.calls,
        reasoning: first.reasoning,
        replay: first.replay,
      },
      { role: "tool", name: call.name, callId: call.id, text: marker },
    );
    const last = await generateTurn();
    ensure(
      !last.calls.length && last.content.includes(marker),
      "模型未能读回工具结果，请检查消息协议",
      502,
    );
  } catch (e) {
    if (e instanceof UpstreamError && e.issue === "tool_schema") {
      const suggestion =
        route.provider.protocol === "openai" && /claude/i.test(route.model.remoteId)
          ? "此 Claude 渠道可尝试 Anthropic Messages 协议。"
          : "请核对服务商的工具协议和模型能力。";
      throw new RequestError(422, "上游拒绝工具定义（tool_schema）。" + suggestion);
    }
    throw e;
  }
}
