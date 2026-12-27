import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import type { Provider } from "../src/data/providers";

type Message = { role: string; content: string; tool_calls?: unknown[] };
export interface Body {
  model: string;
  stream: boolean;
  messages: Message[];
  tools?: { function: { name: string } }[];
}
export const token = "fixture-token-local-only";
export const fixtureRoute = "local/test";
export const makeProvider = (endpoint: string): Provider => ({
  id: "local",
  name: "本地验证",
  logo: "openai",
  credential: true,
  apiKey: token,
  endpoint,
  protocol: "openai",
  latency: null,
  enabled: true,
  models: ["test", "other"].map((remoteId, i) => ({
    id: "local/" + remoteId,
    name: i ? "备用模型" : "测试模型",
    family: "本地验证",
    logo: "openai",
    remoteId,
    published: true,
    description: "",
    context: 128,
    features: ["工具", "视觉", "推理"],
  })),
});
export function json(out: ServerResponse, data: unknown) {
  out.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
}
export function sse(out: ServerResponse, delta: object, finish: string | null = null) {
  if (!out.headersSent) out.writeHead(200, { "content-type": "text/event-stream" });
  out.write(
    "data: " + JSON.stringify({ choices: [{ delta, finish_reason: finish }] }) + "\r\n\r\n",
  );
}
function end(out: ServerResponse, reason = "stop", usage = true) {
  sse(out, {}, reason);
  if (usage)
    out.write('data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":6}}\n\n');
  out.end("data: [DONE]\n\n");
}
async function answer(body: Body, out: ServerResponse) {
  const system = body.messages[0].content,
    prompt = body.messages.at(-1)?.content ?? "";
  const has = (name: string) => body.tools?.some((t) => t.function.name === name);
  const calculated = body.messages.filter((m) => m.role === "tool");
  if (!body.stream && system.includes("MarkAI 的请求分类器")) {
    const { question } = JSON.parse(prompt);
    const task = question === "诊断卡顿" ? "code" : question === "继续上一次" ? "follow" : "simple";
    if (question === "等待分类") await delay(1300);
    const content =
      question === "无效分类"
        ? "no JSON"
        : JSON.stringify({ task, web: question === "最新天气预报" });
    return json(out, {
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 8, completion_tokens: 4 },
    });
  }
  if (!body.stream) {
    const content = system.includes("Translate the entire")
      ? "<translation>Good morning.</translation>"
      : system.includes("会话标题")
        ? "对话标题"
        : system.includes("三个用户")
          ? "如何开始？\n举个例子？\n有哪些注意事项？"
          : "一次性回答";
    return json(out, {
      choices: [{ message: { content }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 6 },
    });
  }
  if (prompt === "Reply only with the number 42.") {
    sse(out, { content: "42" });
    end(out);
    return;
  }
  if (
    has("web_search") &&
    !calculated.length &&
    (prompt.includes("MarkAI 是什么平台") || prompt.includes("最新天气预报"))
  ) {
    sse(out, { reasoning_content: "判断是否需要实时数据" });
    sse(out, {
      tool_calls: [
        {
          index: 0,
          id: "weather",
          type: "function",
          function: { name: "web_search", arguments: JSON.stringify({ query: "当地天气预报" }) },
        },
      ],
    });
    end(out, "tool_calls");
    return;
  }
  if (calculated.length && body.messages[1]?.content.includes("最新天气预报")) {
    sse(out, { reasoning_content: "核对预报日期" });
    sse(out, { content: "天气预报 [1](#ref-1)" });
    end(out);
    return;
  }
  if (prompt.includes("MarkAI 是什么平台") && system.includes("多模型 AI 对话工作台")) {
    sse(out, { content: "MarkAI 是多模型 AI 对话工作台。" });
    end(out);
    return;
  }
  if (has("read_marker")) {
    if (calculated.length) {
      sse(out, { content: calculated[0].content });
      end(out);
    } else {
      sse(out, {
        tool_calls: [
          {
            index: 0,
            id: "challenge",
            type: "function",
            function: { name: "read_marker", arguments: JSON.stringify({ slot: "A" }) },
          },
        ],
      });
      end(out, "tool_calls");
    }
    return;
  }
  if (prompt.includes("拒绝请求")) {
    out.writeHead(403).end();
    return;
  }
  if (prompt.includes("空正文")) {
    sse(out, { reasoning_content: "仅有推理" });
    end(out);
    return;
  }
  if (prompt.includes("断流")) {
    sse(out, { content: "已经收到的部分" });
    out.end();
    return;
  }
  if (prompt.includes("输出上限")) {
    sse(out, { content: "已经收到的部分" });
    end(out, "length");
    return;
  }
  const start = body.messages[1]?.content ?? "";
  if (
    has("calculate_expression") &&
    calculated.length < (start.includes("多次") ? 9 : 1) &&
    !prompt.includes("继续")
  ) {
    sse(out, {
      content: "我来计算。",
      tool_calls: [
        {
          index: 0,
          id: "call-" + calculated.length,
          type: "function",
          function: { name: "calculate_expression", arguments: '{"exp' },
        },
      ],
    });
    sse(out, { tool_calls: [{ index: 0, function: { arguments: 'ression":"12*9"}' } }] });
    end(out, "tool_calls");
    return;
  }
  if (prompt.includes("上一条回答中断")) {
    sse(out, { content: "，已经续写。" });
    end(out);
    return;
  }
  sse(out, { content: "<thi" });
  sse(out, { content: "nk>整理上下文</thi" });
  sse(out, { content: "nk>" });
  if (prompt.includes("慢速")) {
    sse(out, { content: "正在生成第一段" });
    for (let i = 0; i < 45 && !out.destroyed; i++) {
      await delay(110);
      sse(out, { content: "…" });
    }
    if (out.destroyed) return;
    sse(out, { content: "完整结束" });
  } else if (calculated.length)
    sse(out, { content: prompt.includes("declined") ? "已跳过计算。" : "计算结果为 108。" });
  else if (prompt.includes("预览网页"))
    sse(out, { content: "这是页面。\n\n~~~html\n<!doctype html><h1>报告标题</h1>\n~~~" });
  else if (prompt.includes("渲染图表"))
    sse(out, {
      content:
        "~~~mermaid\nflowchart LR\n A[开始] --> B[完成]\n~~~\n\n~~~ts\nconst name = 'MarkAI'\n~~~",
    });
  else if (prompt.includes("资料链接")) sse(out, { content: "资料 [1](#ref-1)" });
  else sse(out, { content: "早上好，今天是新的一天。" });
  end(out, "stop", !prompt.includes("无用量"));
}

export async function upstream(
  handler: (body: Body, res: ServerResponse, req: IncomingMessage) => void | Promise<void> = answer,
) {
  const server = createServer(async (req, res) => {
    if (req.method === "GET") return json(res, { data: [{ id: "test" }, { id: "other" }] });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try {
      if (req.url === "/v1/images/generations" || req.url === "/v1/images/edits") {
        const editing = req.url.endsWith("/edits");
        if (
          editing
            ? !raw.includes('name="image"') || !raw.includes('name="prompt"')
            : JSON.parse(raw).model !== "mock-image"
        )
          return res.writeHead(400).end();
        await delay(600);
        return json(res, {
          data: [{ b64_json: readFileSync("public/apple-touch-icon.png", "base64") }],
        });
      }
      const body = JSON.parse(raw);
      await handler(body, res, req);
    } catch {
      res.writeHead(500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const endpoint = "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/v1";
  return {
    endpoint,
    provider: makeProvider(endpoint),
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
