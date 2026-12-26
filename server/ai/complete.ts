import { attemptRoutes, UpstreamError } from "./failover";
import { randomUUID } from "node:crypto";
import type { Route } from "../catalog";
import { ensure, RequestError } from "../errors";
import { upstream } from "./network";
import { wire, type Round, type Call } from "./wire";
import { ThinkingTagStreamParser, type ThinkingTagStreamEvent } from "./thinking-tag-stream";

type Part = {
  type?: string;
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  thinking?: string;
  input?: object;
  signature?: string;
  summary?: Part[];
  functionCall?: { name: string; args: object };
  name?: string;
  id?: string;
  arguments?: string;
  call_id?: string;
  content?: Part[];
};
type Body = {
  content?: string | Part[];
  reasoning?: string;
  reasoning_content?: string;
  thinking?: string;
  tool_calls?: {
    index?: number;
    id?: string;
    function: { name?: string; arguments?: string | object };
  }[];
};
type Usage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
};
interface Packet {
  type?: string;
  error?: unknown;
  usage?: Usage;
  id?: string;
  choices?: { delta?: Body; message?: Body; finish_reason?: string }[];
  candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
  message?: Body & { usage?: Usage };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  content?: Part[];
  content_block?: Part;
  index?: number;
  stop_reason?: string;
  delta?:
    | string
    | {
        text?: string;
        thinking?: string;
        signature?: string;
        partial_json?: string;
        stop_reason?: string;
      };
  item?: Part;
  output_index?: number;
  response?: { usage?: Usage; output?: Part[] };
  output?: Part[];
  status?: string;
}
const textValue = (value: Body["content"]) =>
  Array.isArray(value) ? value.map((v) => v.text ?? "").join("") : value || "";
export type Result = {
  replay?: Part[];
  content: string;
  reasoning: string;
  calls: Call[];
  reported?: boolean;
  input: number;
  output: number;
  finish: string;
};
async function* packets(res: Response, stream: boolean): AsyncGenerator<Packet> {
  const type = res.headers.get("content-type") || "";
  if (!stream || (type.includes("application/json") && !type.includes("ndjson"))) {
    yield await res.json();
    return;
  }
  ensure(res.body, "模型返回了空内容", 502);
  let buffer = "";
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const raw of lines) {
      const line = raw.replace(/^data:\s*/, "").trim();
      if (line === "[DONE]") return;
      if (line.startsWith("{")) yield JSON.parse(line);
    }
    ensure(buffer.length <= 16 * 1024 * 1024, "回复片段过大", 502);
  }
  const rest = (buffer + decoder.decode()).replace(/^data:\s*/, "").trim();
  if (rest.startsWith("{")) yield JSON.parse(rest);
}
export async function generate(
  round: Round,
  signal: AbortSignal,
  emit: (evt: ThinkingTagStreamEvent) => void,
): Promise<Result> {
  return attemptRoutes(round.route, signal, (route, started) =>
    generateTarget({ ...round, route }, signal, (event) => {
      if (event.text) started();
      emit(event);
    }),
  );
}
async function generateTarget(
  round: Round,
  signal: AbortSignal,
  emit: (evt: ThinkingTagStreamEvent) => void,
): Promise<Result> {
  const { route, options } = round;
  const { protocol, url, body } = wire(round);
  const request = () => upstream(route.provider, protocol, url, body, signal);
  let res;
  try {
    res = await request();
  } catch (err) {
    if (!(err instanceof UpstreamError && err.issue === "stream_options" && body.stream_options))
      throw err;
    delete body.stream_options;
    res = await request();
  }
  const parser = new ThinkingTagStreamParser();
  const calls = new Map<number, Call>();
  const replay: Part[] = [];
  let streamedText = false,
    streamedSummary = false;
  function responseOutput(item: Part, index: number) {
    replay[index] = item;
    if (item.type === "function_call") {
      const current = calls.get(index);
      if (!current) content(item, index);
      else if (item.arguments) current.args = item.arguments;
    }
  }
  function call(i: number, name?: string, id?: string, args?: string, signature?: string) {
    const c = calls.get(i) || {
      id: id || "call_" + randomUUID().replaceAll("-", "").slice(0, 20),
      args: "",
      name: "",
    };
    if (id) c.id = id;
    if (name) c.name = name;
    if (signature) c.signature = signature;
    c.args += args ?? "";
    ensure(c.args.length <= 1_000_000, "技能参数太长，请缩短请求后重试", 502);
    calls.set(i, c);
  }
  const r: Result = { content: "", reasoning: "", input: 0, output: 0, calls: [], finish: "" };
  function push(e: ThinkingTagStreamEvent) {
    r[e.type] += e.text;
    emit(e);
  }
  function text(s?: string) {
    if (s) parser.push(s).forEach(push);
  }
  function think(s?: string) {
    if (s) push({ type: "reasoning", text: s });
  }
  function content(b: Part, i: number) {
    if (b.type === "tool_use")
      call(i, b.name, b.id, b.input && Object.keys(b.input).length ? JSON.stringify(b.input) : "");
    else if (b.type === "function_call") call(i, b.name, b.call_id, b.arguments);
    else if (b.functionCall)
      call(
        calls.size,
        b.functionCall.name,
        undefined,
        JSON.stringify(b.functionCall.args),
        b.thoughtSignature,
      );
    else if (b.type === "reasoning") b.summary?.forEach((part) => think(part.text));
    else if (b.thought || b.thinking) think(b.text || b.thinking);
    else if (b.content) b.content.forEach(content);
    else text(b.text);
  }
  for await (const p of packets(res, options.stream)) {
    signal.throwIfAborted();
    ensure(
      !p.error && p.type !== "error" && p.type !== "response.failed",
      "模型生成中断，请检查模型设置并重试",
      502,
    );
    const usage = p.usage || p.message?.usage || p.response?.usage;
    if (
      usage?.input_tokens != null ||
      usage?.prompt_tokens != null ||
      usage?.completion_tokens != null ||
      usage?.output_tokens != null ||
      p.prompt_eval_count != null ||
      p.eval_count != null ||
      p.usageMetadata?.promptTokenCount != null ||
      p.usageMetadata?.candidatesTokenCount != null
    )
      r.reported = true;
    r.input =
      usage?.input_tokens ??
      usage?.prompt_tokens ??
      p.prompt_eval_count ??
      p.usageMetadata?.promptTokenCount ??
      r.input;
    r.output =
      usage?.output_tokens ??
      usage?.completion_tokens ??
      p.eval_count ??
      (p.usageMetadata
        ? (p.usageMetadata.candidatesTokenCount || 0) + (p.usageMetadata.thoughtsTokenCount || 0)
        : r.output);
    if (protocol === "anthropic") {
      const index = p.index ?? 0;
      if (p.content) {
        replay.push(...p.content);
        p.content.forEach(content);
      }
      if (p.content_block) {
        replay[index] = { ...p.content_block };
        content(p.content_block, index);
      }
      if (typeof p.delta === "object") {
        const block = replay[index];
        if (block) {
          if (p.delta.thinking) block.thinking = (block.thinking ?? "") + p.delta.thinking;
          if (p.delta.signature) block.signature = (block.signature ?? "") + p.delta.signature;
          if (p.delta.text) block.text = (block.text ?? "") + p.delta.text;
        }
        think(p.delta.thinking);
        text(p.delta.text);
        if (p.delta.partial_json) call(p.index || 0, undefined, undefined, p.delta.partial_json);
        if (p.delta.stop_reason) r.finish = p.delta.stop_reason;
      }
      if (p.stop_reason) r.finish = p.stop_reason;
    } else if (protocol === "responses") {
      if (p.type === "response.output_item.added" && p.item?.type === "function_call")
        content(p.item, p.output_index || 0);
      if (p.type === "response.output_item.done" && p.item)
        responseOutput(p.item, p.output_index || 0);
      if (typeof p.delta === "string") {
        if (p.type === "response.output_text.delta") {
          streamedText = true;
          text(p.delta);
        }
        if (p.type === "response.reasoning_summary_text.delta") {
          streamedSummary = true;
          think(p.delta);
        }
        if (p.type === "response.function_call_arguments.delta")
          call(p.output_index || 0, undefined, undefined, p.delta);
      }
      (p.output ?? p.response?.output)?.forEach(responseOutput);
      if (p.type === "response.completed" || p.status === "completed") r.finish = "stop";
      if (p.type === "response.incomplete" || p.status === "incomplete") r.finish = "length";
    } else if (protocol === "google") {
      const parts = p.candidates?.[0]?.content?.parts ?? [];
      for (const part of parts) {
        if (
          part.text &&
          replay.length &&
          !part.thoughtSignature &&
          !replay.at(-1)?.thoughtSignature &&
          replay.at(-1)?.text &&
          !!part.thought === !!replay.at(-1)?.thought
        ) {
          replay.at(-1)!.text += part.text;
        } else replay.push({ ...part });
      }
      parts.forEach(content);
      r.finish = p.candidates?.[0]?.finishReason || r.finish;
    } else {
      const c = p.choices?.[0],
        b = c?.delta || c?.message || p.message;
      if (b) {
        think(b.reasoning_content || b.reasoning || b.thinking);
        text(textValue(b.content));
        b.tool_calls?.forEach((t, i) =>
          call(
            t.index ?? (protocol === "ollama" ? calls.size : i),
            t.function.name,
            t.id,
            typeof t.function.arguments === "string"
              ? t.function.arguments
              : JSON.stringify(t.function.arguments),
          ),
        );
      }
      r.finish = c?.finish_reason || p.done_reason || (p.done ? "stop" : r.finish);
    }
  }
  if (protocol === "responses")
    replay.forEach((item, index) => {
      if (
        (item.type === "message" && !streamedText) ||
        (item.type === "reasoning" && !streamedSummary)
      )
        content(item, index);
    });
  parser.finish().forEach(push);
  r.calls = [...calls.values()];
  if (calls.size && replay.length) {
    if (protocol === "anthropic") {
      for (const [index, tool] of calls) {
        const block = replay[index];
        if (block?.type !== "tool_use") continue;
        try {
          block.input = JSON.parse(tool.args || "{}");
        } catch {
          block.input = {};
        }
      }
    }
    // Signed provider items are for the next tool round only. They never enter
    // message events, workspace history, usage rows, exports, or logs.
    const itemCount = replay.filter(
      (part) => part.type === "tool_use" || part.type === "function_call" || part.functionCall,
    ).length;
    if (itemCount === calls.size) r.replay = replay.filter(Boolean);
  }
  if (/^(length|max_tokens|max_output_tokens|model_context_window_exceeded)$/i.test(r.finish))
    throw new RequestError(422, "已达到输出长度上限，可继续生成或调高输出上限");
  if (
    /^(content_filter|safety|recitation|refusal|blocked|malformed_function_call)$/i.test(r.finish)
  )
    throw new RequestError(422, "模型无法完成当前请求，请调整问题或切换模型");
  ensure(r.calls.length || r.content.trim(), "模型没有返回完整正文，请重试或切换模型", 502);
  if (options.stream && !r.finish) throw new RequestError(502, "上游连接提前结束，可以继续生成");
  return r;
}

export async function complete(
  route: Route,
  system: string,
  prompt: string,
  signal: AbortSignal,
  maxOutput = 4096,
) {
  ensure(!route.model.image, "请选择文本模型");
  const result = await generate(
    {
      route,
      messages: [
        { role: "system", text: system },
        { role: "user", text: prompt },
      ],
      options: { maxOutput, stream: false, thinking: "quick" },
    },
    signal,
    () => {},
  );
  ensure(
    result.content.trim() && !result.calls.length,
    "模型没有返回完整正文，请重试或切换模型",
    502,
  );
  return result;
}
