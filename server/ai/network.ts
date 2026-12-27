import { rotateKeys } from "../key-pool";
import { baseEndpoint as base } from "../../shared/endpoint";
import { UpstreamError } from "./failover";
import { serviceFetch } from "../service-fetch";
import type { Provider, Protocol } from "../../src/data/providers";
import { ensure, RequestError } from "../errors";
import { lookup } from "node:dns";
import ipaddr from "ipaddr.js";
import { Agent, fetch as externalFetch } from "undici";

export function hostProtocol(provider: Provider, modelId: string): Protocol {
  if (
    provider.protocol === "openai" &&
    /^(anthropic\/)?claude-/i.test(modelId) &&
    ["api.commandcode.ai", "api.anthropic.com"].includes(new URL(provider.endpoint).hostname)
  )
    return "anthropic";
  return provider.protocol;
}
export function statusError(status: number) {
  const msg: Record<number, string> = {
    400: "上游未接受请求，请检查模型名称、协议或参数",
    401: "密钥验证失败，请检查服务商配置",
    402: "服务商配额不足，请在后台检查渠道密钥",
    403: "上游拒绝访问，请检查模型权限",
    404: "上游接口或模型不存在，请核对地址",
    408: "上游响应超时",
    413: "上下文过长，请缩短消息或减少历史轮数",
    422: "上游不支持当前参数，请检查生成设置",
    429: "请求过于频繁，请稍后再试",
  };
  return new UpstreamError(
    status,
    (msg[status] || "服务商暂时不可用，请稍后重试或切换模型") + "（" + status + "）",
  );
}
// Recognize the few protocol errors that change our next action. Never forward
// the raw response: it may contain a secret, internal hostname or user text.
export async function requestProblem(res: Response) {
  const reader = res.body?.getReader();
  if (!reader) return statusError(res.status);
  let text = "";
  try {
    const decoder = new TextDecoder();
    while (text.length < 8192) {
      const next = await reader.read();
      if (next.done) break;
      text += decoder.decode(next.value.subarray(0, 8192), { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  // Prefer the reported error. Some gateways echo a copy of the entire
  // original request, including otherwise valid sampling and tool fields.
  try {
    const details = JSON.parse(text);
    const issue = details.error ?? details;
    const parts =
      typeof issue === "string"
        ? [issue]
        : [issue?.code, issue?.type, issue?.message, issue?.param, details.message];
    const description = parts.filter((s) => typeof s === "string").join(" ");
    if (description) text = description;
  } catch {
    /* Plain text error body. */
  }
  if (
    /capability_rejected\s*:\s*tool_schema|(?:tool_schema|input_schema|tools\[\d+\]\.function\.parameters)/i.test(
      text,
    )
  )
    return new UpstreamError(
      res.status,
      "当前模型拒绝了工具定义，请切换支持工具的模型，或关闭技能后重试。",
      "tool_schema",
    );
  if (/stream_options|include_usage/i.test(text))
    return new UpstreamError(res.status, "该接口不支持流式用量统计。", "stream_options");
  return statusError(res.status);
}
export const jsonHeaders = (key: string, protocol: Protocol = "openai") => {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (protocol === "anthropic") headers.set("anthropic-version", "2023-06-01");
  if (key) {
    if (protocol === "anthropic") headers.set("x-api-key", key);
    else if (protocol === "google") headers.set("x-goog-api-key", key);
    else headers.set("Authorization", "Bearer " + key);
  }
  return headers;
};
const recent = new Map<string, number[]>();
function enforceLimit(p: Provider) {
  if (!p.rpmLimit) return;
  const now = Date.now(),
    calls = (recent.get(p.id) || []).filter((t) => now - t < 60_000);
  ensure(calls.length < p.rpmLimit, "渠道已达到每分钟限额，请稍后再试或切换模型", 429);
  recent.set(p.id, [...calls, now]);
}
export async function upstream(
  p: Provider,
  protocol: Protocol,
  url: string,
  body: object | null,
  signal: AbortSignal,
  retryPolicy: "standard" | "explicit-rejection" = "standard",
) {
  enforceLimit(p);
  signal.throwIfAborted();
  const keys = rotateKeys("provider:" + p.id, [p.apiKey || "", ...(p.backupKeys || [])]);
  const attempts = Math.max(keys.length, 1 + Number(p.retries || 0));
  for (let i = 0; i < attempts; i++) {
    signal.throwIfAborted();
    const slot = keys[i % keys.length];
    const headers = jsonHeaders(slot.key, protocol);
    for (const h of p.customHeaders || []) {
      if (
        slot.key &&
        /^(authorization|x-goog-api-key|x-api-key)$/i.test(h.key) &&
        headers.has(h.key)
      )
        continue;
      headers.set(h.key, h.value);
    }
    if (body instanceof FormData) headers.delete("content-type");
    const timeout = AbortSignal.timeout(Math.max(2, Number(p.timeout) || 120) * 1000);
    try {
      const res = await serviceFetch(url, {
        headers,
        method: body ? "POST" : "GET",
        body: !body ? undefined : body instanceof FormData ? body : JSON.stringify(body),
        signal: AbortSignal.any([signal, timeout]),
        redirect: "error",
      });
      if (res.ok) return res;
      if (res.status === 400 || res.status === 422) throw await requestProblem(res);
      await res.body?.cancel();
      const retryable = slot.rejected(res.status)
        ? i + 1 < keys.length
        : retryPolicy === "standard" && [408, 502, 503, 504].includes(res.status);
      if (!retryable || i + 1 === attempts) throw statusError(res.status);
    } catch (error) {
      if (
        retryPolicy === "explicit-rejection" ||
        (error instanceof RequestError && error.statusCode !== 504) ||
        i + 1 === attempts ||
        signal.aborted ||
        timeout.aborted
      )
        throw error;
    }
  }
  throw new RequestError(502, "连接失败，请检查模型服务地址");
}
export async function discover(p: Provider, signal: AbortSignal) {
  const url = base(p.endpoint) + (p.protocol === "ollama" ? "/api/tags" : "/models");
  const res = await upstream(p, p.protocol, url, null, signal);
  const data = await res.json().catch(() => null);
  ensure(data, "上游没有返回模型列表，请检查 Base URL 路径或手动添加模型", 502);
  const list: unknown = data?.data ?? data?.models ?? data;
  ensure(Array.isArray(list), "此渠道不支持自动获取列表，请手动添加模型", 502);
  const ids = new Set<string>();
  for (const value of list) {
    const raw = typeof value === "string" ? value : (value?.id ?? value?.name);
    if (typeof raw === "string" && raw && raw.length <= 300)
      ids.add(
        p.protocol === "google" || new URL(url).hostname === "generativelanguage.googleapis.com"
          ? raw.replace(/^models\//, "")
          : raw,
      );
  }
  return [...ids];
}
// External media are never fetched with channel credentials or followed to other origins.
function publicIp(addr: string) {
  return ipaddr.isValid(addr) && ipaddr.process(addr).range() === "unicast";
}
const agent = new Agent({
  connect: {
    lookup: (hostname, options, done) => {
      lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return done(error, "", 4);
        const safe = addresses.filter((item) => publicIp(item.address));
        if (!safe.length) return done(new Error("连接地址不受支持"), "", 4);
        if (options.all) done(null, safe);
        else done(null, safe[0].address, safe[0].family);
      });
    },
  },
});
export function fetchWeb(url: URL, init: RequestInit) {
  webUrl(url.href);
  return fetch(url, { ...init, dispatcher: agent, redirect: "manual" } as RequestInit);
}
export function webUrl(raw: string) {
  const url = new URL(raw);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  ensure(
    !url.username &&
      !url.password &&
      ["http:", "https:"].includes(url.protocol) &&
      !url.port &&
      !/^(localhost|.*\.localhost)$/.test(host) &&
      (!ipaddr.isValid(host) || publicIp(host)),
    "链接需要公开的网页地址",
  );
  return url;
}
export async function media(raw: string, type: "audio" | "image", signal: AbortSignal) {
  const url = webUrl(raw);
  if (url.protocol === "http:") url.protocol = "https:";
  const res = await externalFetch(url, { dispatcher: agent, signal, redirect: "error" });
  const mime = res.headers.get("content-type")?.split(";")[0] ?? "";
  ensure(
    res.ok &&
      (type === "image" ? /^image\/(png|jpeg|webp|gif|avif)$/ : /^audio\/[\w.+-]+$/).test(mime) &&
      res.body,
    "服务商未返回可用的媒体文件",
    502,
  );
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const b of res.body) {
    size += b.length;
    ensure(size <= 32 * 1024 * 1024, "媒体文件过大");
    chunks.push(Buffer.from(b));
  }
  ensure(size, "返回了空文件", 502);
  return { mime, bytes: Buffer.concat(chunks) };
}
