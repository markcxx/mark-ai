import type { Route } from "../catalog";
import { chatEndpoint } from "../../shared/endpoint";
import { hostProtocol } from "./network";
import {
  compatibilityThinking,
  effort,
  anthropicOptions,
  geminiThinking,
} from "./reasoning-options";
import { getThinkingPolicy } from "./thinking";
import type { Protocol } from "../../src/data/providers";

export type Image = { mime: string; data: string };
export type Call = { id: string; name: string; args: string; signature?: string };
export type Message = {
  role: "system" | "user" | "assistant" | "tool";
  // Native tool-continuation payloads stay on the server for a single /chat request.
  replay?: unknown[];
  text: string;
  images?: Image[];
  name?: string;
  reasoning?: string;
  calls?: Call[];
  callId?: string;
};
export type FunctionSpec = { name: string; description: string; parameters: object };
export type Sampling = {
  maxOutput: number;
  thinking?: "auto" | "quick" | "deep";
  stream: boolean;
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stops?: string[];
  seed?: number;
  json?: boolean;
  effort?: "low" | "medium" | "high";
};
export type Round = {
  route: Route;
  messages: Message[];
  options: Sampling;
  tools?: FunctionSpec[];
};
export type WireRequest = { url: string; protocol: Protocol; body: Record<string, unknown> };
export const imageData = ({ mime, data }: Image) => "data:" + mime + ";base64," + data;
function openAiInput(m: Message) {
  if (m.role === "tool") return { role: "tool", tool_call_id: m.callId, content: m.text };
  if (m.role === "assistant" && m.calls)
    return {
      role: m.role,
      content: m.text || null,
      reasoning_content: m.reasoning || undefined,
      tool_calls: m.calls.map((c) => ({
        id: c.id,
        type: "function",
        function: { name: c.name, arguments: c.args },
      })),
    };
  return {
    role: m.role,
    content: m.images?.length
      ? [
          { type: "text", text: m.text },
          ...m.images.map((img) => ({ type: "image_url", image_url: { url: imageData(img) } })),
        ]
      : m.text,
  };
}
function parameters(args: string) {
  try {
    return JSON.parse(args || "{}");
  } catch {
    return {};
  }
}
function responseInput(messages: Message[]) {
  const input: unknown[] = [];
  for (const m of messages) {
    if (m.role === "assistant" && m.replay?.length) {
      input.push(...m.replay);
      continue;
    }
    if (m.role === "tool") {
      input.push({ type: "function_call_output", call_id: m.callId, output: m.text });
      continue;
    }
    if (m.text || m.images?.length)
      input.push({
        role: m.role,
        content: m.images?.length
          ? [
              { type: "input_text", text: m.text },
              ...m.images.map((img) => ({ type: "input_image", image_url: imageData(img) })),
            ]
          : m.text,
      });
    for (const call of m.calls || [])
      input.push({
        type: "function_call",
        call_id: call.id,
        name: call.name,
        arguments: call.args,
      });
  }
  return input;
}
function blocks(messages: Message[], google: boolean) {
  const result: { role: string; parts?: unknown[]; content?: unknown[] }[] = [];
  function insert(role: string, parts: unknown[]) {
    const last = result.at(-1);
    if (last?.role === role) (last.parts || last.content)?.push(...parts);
    else result.push(google ? { role, parts } : { role, content: parts });
  }
  for (const m of messages) {
    if (m.role === "tool") {
      insert("user", [
        google
          ? { functionResponse: { name: m.name, response: { result: m.text } } }
          : { type: "tool_result", tool_use_id: m.callId, content: m.text },
      ]);
      continue;
    }
    if (m.role === "assistant" && m.replay?.length) {
      insert(google ? "model" : "assistant", m.replay);
      continue;
    }
    const content: unknown[] = [];
    for (const img of m.images || [])
      content.push(
        google
          ? { inlineData: { mimeType: img.mime, data: img.data } }
          : { type: "image", source: { type: "base64", media_type: img.mime, data: img.data } },
      );
    if (m.text) content.push(google ? { text: m.text } : { type: "text", text: m.text });
    for (const c of m.calls || [])
      content.push(
        google
          ? {
              functionCall: { name: c.name, args: parameters(c.args) },
              thoughtSignature: c.signature,
            }
          : { type: "tool_use", name: c.name, id: c.id, input: parameters(c.args) },
      );
    if (content.length) insert(google && m.role === "assistant" ? "model" : m.role, content);
  }
  return result;
}

export function wire({
  route: { provider, model: m },
  messages,
  options: o,
  tools,
}: Round): WireRequest {
  const model = m.remoteId;
  const protocol = hostProtocol(provider, model);
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.text)
    .join("\n");
  const chat = messages.filter((m) => m.role !== "system");
  const fns = tools?.length ? tools : undefined;
  const max = Math.min(m.maxOutput || Infinity, o.maxOutput);
  const { stream } = o;
  const url = chatEndpoint(provider.endpoint, protocol, model, stream);
  const sampling = { temperature: o.temperature, top_p: o.topP };
  const normalTools = fns?.map((fn) => ({ type: "function", function: fn }));
  switch (protocol) {
    case "anthropic":
      return {
        protocol,
        url,
        body: {
          model,
          system,
          stream,
          messages: blocks(chat, false),
          max_tokens: max,
          ...anthropicOptions(m, o, max),
          stop_sequences: o.stops,
          tools: fns?.map(({ name, description, parameters }) => ({
            name,
            description,
            input_schema: parameters,
          })),
        },
      };
    case "google": {
      return {
        protocol,
        url,
        body: {
          systemInstruction: system ? { parts: [{ text: system }] } : undefined,
          contents: blocks(chat, true),
          generationConfig: {
            thinkingConfig: geminiThinking(model, o),
            temperature: o.temperature,
            topP: o.topP,
            maxOutputTokens: max,
            stopSequences: o.stops,
            responseMimeType: o.json ? "application/json" : undefined,
          },
          tools: fns && [{ functionDeclarations: fns }],
        },
      };
    }
    case "responses":
      return {
        protocol,
        url,
        body: {
          model,
          instructions: system,
          input: responseInput(chat),
          store: false,
          stream,
          max_output_tokens: max,
          tools: fns?.map((fn) => ({ ...fn, type: "function" })),
          text: o.json ? { format: { type: "json_object" } } : undefined,
          reasoning:
            effort(o) && m.features.includes("推理")
              ? { effort: effort(o), summary: o.thinking === "deep" ? "auto" : undefined }
              : undefined,
        },
      };
    case "ollama":
      return {
        protocol,
        url,
        body: {
          model,
          stream,
          messages: messages.map((m) => ({
            role: m.role,
            content: m.text,
            images: m.images?.map((i) => i.data),
            tool_name: m.name,
            tool_calls: m.calls?.map((c) => ({
              function: { name: c.name, arguments: parameters(c.args) },
            })),
          })),
          options: { ...sampling, num_predict: max, stop: o.stops, seed: o.seed },
          format: o.json ? "json" : undefined,
          tools: normalTools,
          think: o.thinking === "deep" ? true : o.thinking === "quick" ? false : undefined,
        },
      };
    default: {
      const policy = getThinkingPolicy({
        id: model,
        provider: provider.id,
        baseUrl: provider.endpoint,
        runtime: "openai-compatible",
      });

      const reasoning = /^(?:openai\/)?(gpt-[56]|o[134])/i.test(model);
      const avoidSampling = reasoning || /kimi-k(?:2\.[5-9]|[34])/i.test(model);
      return {
        protocol,
        url,
        body: {
          model,
          messages: messages.map(openAiInput),
          stream,
          stream_options: stream ? { include_usage: true } : undefined,
          tools: normalTools,
          tool_choice: fns && policy?.autoToolChoice ? "auto" : undefined,
          ...compatibilityThinking(provider, m, o),
          ...(reasoning ? { max_completion_tokens: max } : { max_tokens: max }),
          ...(avoidSampling
            ? {}
            : {
                ...sampling,
                frequency_penalty: o.frequencyPenalty || undefined,
                presence_penalty: o.presencePenalty || undefined,
              }),
          stop: o.stops,
          response_format: o.json ? { type: "json_object" } : undefined,
          seed: o.seed,
        },
      };
    }
  }
}
