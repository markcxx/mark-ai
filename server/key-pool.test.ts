import { afterEach, expect, it, vi } from "vitest";
import { withKeys } from "./key-pool";
import { fetchRetrievalJson } from "./search/retrieval";
import { makeProvider } from "../tests/upstream";
import { upstream } from "./ai/network";

const signal = new AbortController().signal;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("同一渠道的并发请求按顺序使用不同密钥，去重，配置变化后重置", async () => {
  const keys: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    keys.push(new Headers(init.headers).get("authorization")!);
    return Response.json({});
  });
  const p = {
    ...makeProvider("https://fixture.example/v1"),
    apiKey: "a",
    backupKeys: ["b", "c", "a", "b"],
  };
  const call = () => upstream(p, "openai", p.endpoint, {}, signal);
  await Promise.all([call(), call(), call(), call()]);
  p.backupKeys = ["d"];
  await call();
  expect(keys).toEqual(["Bearer a", "Bearer b", "Bearer c", "Bearer a", "Bearer a"]);
});
it("模型遇到配额拒绝可立即换钥，兼容不同协议的鉴权头", async () => {
  const requests: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    const h = new Headers(init.headers);
    const key = h.get("x-api-key") ?? h.get("x-goog-api-key")!;
    requests.push(key);
    return new Response(null, { status: key === "a" ? 402 : 200 });
  });
  const p = { ...makeProvider("https://example.org"), apiKey: "a", backupKeys: ["b"] };
  await upstream(p, "anthropic", p.endpoint, {}, signal);
  await upstream(p, "google", p.endpoint, {}, signal);
  expect(requests).toEqual(["a", "b", "b"]);
});
it("Tavily 搜索与摘录共用一组，Firecrawl 独立轮询，限流后暂时跳过再恢复", async () => {
  vi.useFakeTimers();
  const keys: string[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    keys.push(new Headers(init.headers).get("authorization")!);
    return Response.json({}, { status: keys.length === 1 ? 429 : 200 });
  });
  const request = (path: string) => fetchRetrievalJson("https://" + path, ["a", "b"], {}, signal);
  await request("tavily.example/search");
  await request("fire.example/scrape");
  await request("tavily.example/extract");
  vi.advanceTimersByTime(61000);
  await request("tavily.example/search");
  await request("fire.example/scrape");
  expect(keys).toEqual(["Bearer a", "Bearer b", "Bearer a", "Bearer b", "Bearer a", "Bearer b"]);
});
it("无效参数、未知处理结果以及主动取消不会换钥重复发送", async () => {
  for (const status of [400, 422, 503]) {
    const send = vi.fn(async () => new Response(null, { status }));
    expect((await withKeys("test", ["a", "b"], signal, send)).status).toBe(status);
    expect(send).toHaveBeenCalledOnce();
  }
  const ctrl = new AbortController();
  const send = vi.fn(async () => {
    ctrl.abort();
    return new Response(null, { status: 401 });
  });
  await expect(withKeys("abort", ["a", "b"], ctrl.signal, send)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(send).toHaveBeenCalledOnce();
});
