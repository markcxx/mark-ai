import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { fixtureSite } from "../tests/fixture-site";
import type { FastifyInstance } from "fastify";

import { fixtureRoute, upstream, token } from "../tests/upstream";
import type { ChatEvent } from "../shared/protocol";
import type { ChatRequest } from "./ai/validation";
import type { Approve } from "./ai/skills";

const web = vi.hoisted(() =>
  vi.fn(async () => ({
    images: [],
    results: [{ url: "https://example.org", title: "Reference", content: "Search result" }],
  })),
);
vi.mock("./search/tavily", () => ({ searchTavily: web }));
let server: Awaited<ReturnType<typeof upstream>>;
let app: FastifyInstance, fixture: Awaited<ReturnType<typeof fixtureSite>>;
const headers = {
  cookie: "",
  host: "localhost",
  "x-markai": "workspace",
  origin: "http://localhost",
};
async function run(
  input: Partial<ChatRequest>,
  approve: Approve = async () => true,
  controller = new AbortController(),
) {
  const { chat } = await import("./ai/chat"),
    { inputSchema } = await import("./ai/validation");
  const events: ChatEvent[] = [];
  const stream = chat(
    "fixture-owner",
    inputSchema.parse({ model: fixtureRoute, prompt: "早上好", ...input }),
    controller.signal,
    (e) => events.push(structuredClone(e)),
    approve,
    app.library("fixture-owner"),
  );
  await stream;
  return events;
}
beforeAll(async () => {
  fixture = await fixtureSite();
  server = await upstream();
  const storage = await import("./db");

  await storage.saveConfig("providers", [server.provider]);
  const { defaults } = await import("./catalog");
  await storage.saveConfig("facilities", {
    ...defaults,
    translation: "local/other",
    speech: { ...defaults.speech, provider: "private-speech-channel", model: "qwen3-tts-flash" },
  });
  const { createApi } = await import("./app");
  app = await createApi(fixture.directory, fixture.archive);
  const profile = await fixture.provision("Mark Chen", true, "fixture-owner");
  const login = await app.inject({
    url: "/api/auth/login",
    method: "POST",
    headers,
    payload: profile,
  });
  expect(login.statusCode).toBe(200);
  headers.cookie = login.cookies.map((c) => c.name + "=" + c.value).join("; ");
  await app.ready();
}, 40000);
afterAll(async () => {
  await app?.close();
  server?.close();
  await fixture?.close();
});
describe("对话与技能", () => {
  it("拆开思考标签和正文，只有服务商实际返回统计才展示 Token", async () => {
    const events = await run({});
    expect(events.map((e) => (e.type === "reasoning" ? e.text : "")).join("")).toBe("整理上下文");
    expect(events.map((e) => (e.type === "content" ? e.text : "")).join("")).toBe(
      "早上好，今天是新的一天。",
    );
    expect(events.find((e) => e.type === "usage")).toMatchObject({ input: 10, output: 6 });
    expect(events.at(-1)?.type).toBe("done");
    expect((await run({ prompt: "无用量" })).some((e) => e.type === "usage")).toBe(false);
  });
  it("按真实回复结束多轮技能调用，累计每轮用量", async () => {
    const events = await run({ prompt: "多次", tools: ["calculator"] });
    const steps = events.filter((e) => e.type === "step" && e.done);
    expect(steps).toHaveLength(9);
    expect(steps.at(-1)).toMatchObject({ step: { detail: "12*9 = 108" } });
    expect(events.filter((e) => e.type === "usage").at(-1)).toMatchObject({
      input: 100,
      output: 60,
    });
    expect(events.at(-1)?.type).toBe("done");
  });
  it("自动搜索模式只有收到模型调用时才访问搜索服务", async () => {
    web.mockClear();
    const events = await run({ tools: ["web"], searchMode: "auto" });
    expect(web).not.toHaveBeenCalled();
    expect(events.at(-1)?.type).toBe("done");
  });
  it("开启自动联网后，直接回答平台身份，仅为时效问题调用搜索并分两轮思考", async () => {
    web.mockClear();
    const local = await run({ prompt: "MarkAI 是什么平台？", tools: ["web"] });
    expect(local).toContainEqual({ type: "content", text: "MarkAI 是多模型 AI 对话工作台。" });
    expect(web).not.toHaveBeenCalled();
    const events = await run({ prompt: "最新天气预报", tools: ["web"], searchMode: "auto" });
    expect(web).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ query: "当地天气预报" }));
    expect(
      events.flatMap((e) =>
        e.type === "reasoning" ? [e.text] : e.type === "step" && e.done ? [e.step.kind] : [],
      ),
    ).toEqual(["判断是否需要实时数据", "search", "核对预报日期"]);
  });
  it("等待授权，拒绝后不执行，允许后显示真实结果", async () => {
    for (const allow of [false, true]) {
      const approval = vi.fn(async () => allow);
      const events = await run({ confirm: ["calculator"], tools: ["calculator"] }, approval);
      expect(approval).toHaveBeenCalledOnce();
      expect(events.find((e) => e.type === "step")).toMatchObject({ step: { consent: "pending" } });
      expect(events.filter((e) => e.type === "step").at(-1)).toMatchObject({
        done: true,
        step: { consent: allow ? "granted" : "declined" },
      });
      expect(events.some((e) => e.type === "block")).toBe(allow);
      expect(events.at(-1)?.type).toBe("done");
    }
  });
  it("联网首次查询不包含引用及私有历史", async () => {
    const events = await run({
      prompt: "引用内容\n> 私人笔记\n\n资料链接",
      searchQuery: "资料链接",
      searchMode: "always",
      tools: ["web"],
    });
    expect(web).toHaveBeenCalledWith(expect.objectContaining({ query: "资料链接" }));
    expect(events.find((e) => e.type === "sources")).toMatchObject({
      sources: [{ site: "example.org" }],
    });
  });
  it.each([
    ["空正文", "完整正文"],
    ["断流", "提前结束"],
    ["输出上限", "输出长度上限"],
    ["拒绝请求", "模型权限"],
  ])("%s 保留中断状态", async (prompt, error) => {
    await expect(run({ prompt })).rejects.toThrow(error);
  });
  it("停止等待中的请求不会继续", async () => {
    const controller = new AbortController();
    const approval = async () => {
      controller.abort();
      controller.signal.throwIfAborted();
      return true;
    };
    await expect(
      run({ tools: ["calculator"], confirm: ["calculator"] }, approval, controller),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
  it("续写时不再执行首次检索", async () => {
    web.mockClear();
    const events = await run({ prompt: "资料链接", continuation: "已有片段", tools: ["web"] });
    expect(events.find((e) => e.type === "content")).toMatchObject({ text: "，已经续写。" });
    expect(web).not.toHaveBeenCalled();
  });
});
describe("服务配置和版本", () => {
  it("翻译采用系统、原消息或指定渠道，剥离包装，只发送本条消息", async () => {
    const call = (choice: string) =>
      app.inject({
        method: "POST",
        url: "/api/translate",
        headers,
        payload: { choice, target: "en", text: "早安。", source: fixtureRoute },
      });
    for (const [choice, model] of [
      ["system", "openai/备用模型"],
      ["follow", "openai/测试模型"],
      [fixtureRoute, "openai/测试模型"],
      ["openai/备用模型", "openai/备用模型"],
    ]) {
      const result = await call(choice);
      expect(result.json()).toEqual({ model, translation: "Good morning." });
    }
    expect((await call("missing/name")).statusCode).toBe(404);
  });
  it("未登录或非管理账号无法检查配置，更新保留密钥，拒绝旧版本", async () => {
    const url = "/api/admin/providers/local";
    const check = await app.inject({
      method: "POST",
      url: url + "/check",
      headers: { ...headers, cookie: "", host: "example.org", origin: "http://example.org" },
      payload: {},
    });
    expect(check.statusCode).toBe(401);
    const boot = await app.inject({ url: "/api/bootstrap", headers });
    expect(boot.body).not.toContain(token);
    expect(boot.json().catalog).not.toHaveProperty("channels");
    expect(boot.body).not.toMatch(/local\/test|本地验证|remoteId|backupKeys|customHeaders/);
    expect(boot.json().catalog.providers[0].name).toBe("OpenAI");
    const read = await app.inject({ url: "/api/admin/catalog", headers });
    expect(read.body).not.toContain(token);
    const { channels: providers, revision } = read.json();
    expect(providers[0].endpoint).toEqual(server.endpoint);
    const provider = { ...providers[0], name: "改名" };
    const save = (value: object, r = revision) =>
      app.inject({ url, method: "PUT", headers, payload: { provider: value, revision: r } });
    const update = await save(provider);
    expect(update.statusCode, update.body).toBe(200);
    expect(update.body).not.toContain(token);
    const config = await import("./catalog");
    expect(config.providers()[0].apiKey).toBe(token);
    expect((await save(provider)).statusCode).toBe(409);
    expect(
      (await save({ ...provider, endpoint: "https://example.org" }, revision + 1)).statusCode,
    ).toBe(400);
  });
  it("按已保存的指定渠道验证正文和双轮工具，检查记录只向管理员展示", async () => {
    const check = (mode: string) =>
      app.inject({
        method: "POST",
        url: "/api/admin/providers/local/check",
        headers,
        payload: { model: fixtureRoute, mode },
      });
    const listing = await app.inject({
      method: "POST",
      url: "/api/admin/providers/local/check",
      headers,
      payload: { list: true },
    });
    expect(listing.json()).toMatchObject({
      mode: "list",
      stamp: { ok: true },
      ids: ["test", "other"],
    });
    const invalid = await check("image");
    expect(invalid.statusCode).toBe(400);
    for (const mode of ["chat", "tools"]) {
      const res = await check(mode);
      expect(res.json()).toMatchObject({ mode, stamp: { ok: true, time: expect.any(Number) } });
    }
    const admin = (await app.inject({ url: "/api/admin/catalog", headers })).json();
    expect(admin.channels[0].connection.ok).toBe(true);
    expect(admin.facilities.speech.provider).toBe("private-speech-channel");
    expect(admin.checks[fixtureRoute]).toMatchObject({ chat: { ok: true }, tools: { ok: true } });
    const publicList = (await app.inject({ url: "/api/public/models", headers })).json();
    expect(publicList).not.toHaveProperty("checks");
    expect(publicList.facilities.speech.provider).toBe("dashscope");
    expect(JSON.stringify(publicList)).not.toContain("private-speech-channel");
    expect(JSON.stringify(publicList)).not.toMatch(
      /local\/test|本地验证|remoteId|备份渠道|endpoint|apiKey/,
    );
  });
  it("将旧版偏好、引用、回复和统计中的模型引用转换成公开标识，保留原文", async () => {
    const prompt = "请分析 local/test 这段原始文本";
    const save = async (id: string, data: object) => {
      const result = await app.inject({
        method: "PUT",
        url: "/api/documents",
        headers,
        payload: { id, revision: 0, data },
      });
      expect(result.statusCode).toBe(200);
    };
    await save("thread:migration", {
      id: "migration",
      options: { modelId: "local/other" },
      turns: [
        {
          prompt,
          quotes: [{ modelId: fixtureRoute, text: prompt }],
          replies: [{ modelId: fixtureRoute, translator: "local/other", text: prompt }],
        },
      ],
    });
    await save("preferences", {
      defaultModel: fixtureRoute,
      favorites: [fixtureRoute, "openai/测试模型", "local/other"],
      auxiliary: { translate: fixtureRoute },
    });
    const bootstrap = (await app.inject({ url: "/api/bootstrap", headers })).json();
    const preferences = bootstrap.docs.find((v: { id: string }) => v.id === "preferences").data;
    expect(preferences).toMatchObject({
      defaultModel: "openai/测试模型",
      favorites: ["openai/测试模型", "openai/备用模型"],
      auxiliary: { translate: "openai/测试模型" },
    });
    const loaded = (await app.inject({ url: "/api/documents/thread:migration", headers })).json()
      .data;
    expect(loaded).toEqual(
      bootstrap.docs.find((v: { id: string }) => v.id === "thread:migration").data,
    );
    expect(loaded).toMatchObject({
      options: { modelId: "openai/备用模型" },
      turns: [
        {
          prompt,
          quotes: [{ modelId: "openai/测试模型", text: prompt }],
          replies: [{ modelId: "openai/测试模型", translator: "openai/备用模型", text: prompt }],
        },
      ],
    });
    expect(bootstrap.usage.some((v: { model: string }) => v.model.startsWith("local/"))).toBe(
      false,
    );
  });
  it("会话修订不能覆盖更新的数据", async () => {
    const save = (revision: number, title: string) =>
      app.inject({
        method: "PUT",
        url: "/api/documents",
        headers,
        payload: { id: "thread:abc", revision, data: { id: "abc", title, turns: [] } },
      });
    expect((await save(0, "初次")).json().revision).toBe(1);
    expect((await save(1, "再次")).json().revision).toBe(2);
    expect((await save(1, "覆盖")).statusCode).toBe(409);
    expect((await app.inject({ url: "/api/bootstrap", headers })).json().docs[0].data.title).toBe(
      "再次",
    );
  });
});
describe("模型评测", () => {
  it("只公开评测图形和筛选项，服务密钥不进入目录", async () => {
    const { download, info } = await import("./rankings/catalog");
    const { saveConfig } = await import("./db");
    const { facilities } = await import("./catalog");
    const data = await download("test-only", async (url) => {
      const i = Number(new URL(url).searchParams.get("page"));
      return Response.json({
        intelligence_index_version: 5.1,
        pagination: { page: i, total: 2, has_more: i === 1 },
        data: [
          {
            id: "model" + i,
            slug: "vendor" + i,
            name: "Model & " + i,
            evaluations: {
              artificial_analysis_intelligence_index: i,
              artificial_analysis_coding_index: null,
            },
            performance: { median_output_tokens_per_second: 30 },
            performance_v3: {
              mean_time_to_first_token_seconds: i / 10,
              mean_output_tokens_per_second: 17 + i,
            },
          },
        ],
      });
    });
    expect(data.models[0].scores).toEqual({ intelligence: 1, latency: 0.1, speed: 18 });
    expect(info(data).metrics).not.toContain("coding");
    expect(info(data).models[0]).not.toHaveProperty("scores");
    await saveConfig("evaluations", data);
    await saveConfig("facilities", { ...facilities(), analysis: "do-not-expose" });
    for (const path of [
      "public/rankings",
      "public/rankings/chart?metric=latency",
      "public/models",
      "bootstrap",
    ]) {
      const result = await app.inject({ url: "/api/" + path, headers, method: "GET" });
      expect(result.body).not.toContain("do-not-expose");
      expect(result.body).not.toContain("scores");
      if (path.includes("chart?")) expect(result.json().matches[0].id).toBe("model1");
    }
  });
  it("不同版本的分页不可拼接为新数据", async () => {
    const { download } = await import("./rankings/catalog");
    await expect(
      download("fixture", async (url) => {
        const page = Number(new URL(url).searchParams.get("page"));
        return Response.json({
          intelligence_index_version: page,
          pagination: { page, has_more: page === 1 },
          data: [
            {
              id: "m" + page,
              slug: "s",
              name: "Model",
              evaluations: { artificial_analysis_intelligence_index: 2 },
            },
          ],
        });
      }),
    ).rejects.toThrow("版本");
  });
});
describe("搜索媒体与偏好", () => {
  it("图片只通过登录账号授权的地址加载，保留原地址作来源", async () => {
    const { imageRoute, loadImage } = await import("./search/media");
    const address = "https://images.example.org/file.png";
    const route = imageRoute("research-owner", address)!;
    expect(route).toContain("/api/web-image?");
    expect(imageRoute("research-owner", address)).toBe(route);
    const wrong = await app.inject({ method: "GET", headers, url: route });
    expect(wrong.statusCode).toBe(403);
    const controller = new AbortController();
    const { readFileSync } = await import("node:fs");
    const result = await loadImage(
      address,
      controller.signal,
      async () => new Response(readFileSync("public/apple-touch-icon.png")),
    );
    expect(result.mime).toBe("image/png");
    await expect(
      loadImage(address, controller.signal, async () => new Response("<html>失效</html>")),
    ).rejects.toMatchObject({ statusCode: 415 });
  });
});
it("长对话压缩使用辅助模型，原始记录保持不变，关闭后不生成摘要", async () => {
  const history = Array.from({ length: 101 }, () => [
    { role: "user" as const, text: "为什么".repeat(10) },
    { role: "assistant" as const, text: "回答".repeat(20) },
  ]).flat();
  const events = await run({ history, compress: true, compressAt: 5, summaryModel: "local/other" });
  expect(events).toContainEqual(
    expect.objectContaining({
      type: "step",
      done: true,
      step: expect.objectContaining({
        title: "已整理上下文",
        detail: expect.stringContaining("轮合并为摘要"),
      }),
    }),
  );
  expect(history).toHaveLength(202);
  expect(events.at(-1)).toMatchObject({ type: "done" });
  const full = await run({ history, compress: false, compressAt: 5 });
  expect(full.some((e) => e.type === "step")).toBe(false);
  expect(full.at(-1)).toMatchObject({ type: "done" });
});
describe("草稿按对话保存", () => {
  const url = "/api/documents/drafts";
  const first = { text: "第一份", files: [] };
  const second = { text: "另一份", files: [] };
  function save(payload: object[], actor = "fixture-owner") {
    return app.inject({
      method: "PATCH",
      url,
      headers: { ...headers, "x-markai-account": actor },
      payload,
    });
  }
  it("浏览器账号切换后不接受旧页面写入", async () => {
    expect((await save([{ slot: "new", before: null, after: first }], "other")).statusCode).toBe(
      412,
    );
    expect((await app.inject({ url, headers })).statusCode).toBe(404);
  });
  it("允许重复提交同一结果，遇到其中一处冲突则不写入整批改动", async () => {
    const change = { slot: "new", before: null, after: first };
    expect((await save([change])).statusCode).toBe(200);
    expect((await save([change])).statusCode).toBe(200);
    expect(
      (
        await save([
          { slot: "topic", before: null, after: second },
          { ...change, after: second },
        ])
      ).statusCode,
    ).toBe(409);
    expect((await app.inject({ url, headers })).json().data.drafts).toEqual({ new: first });
    expect((await save([{ slot: "new", before: first, after: null }])).statusCode).toBe(200);
    expect((await app.inject({ url, headers })).json().data.drafts).toEqual({});
  });
});

it("后台指定 Auto 型号立即生效，联网判断不能覆盖回答模型", async () => {
  const { facilities, publicFacilities } = await import("./catalog");
  const { saveConfig } = await import("./db");
  const initial = facilities();
  const save = (router?: string, autoModel?: string) =>
    app.inject({
      url: "/api/admin/services",
      method: "PUT",
      headers,
      payload: {
        revision: publicFacilities(true).revision,
        router,
        autoModel,
        title: "",
        translation: "",
        speech: {
          provider: "openai",
          model: "tts",
          voice: "alloy",
          language: "Auto",
          endpoint: "https://speech.example.org/v1/audio/speech",
        },
        search: {},
      },
    });
  const first = "openai/测试模型";
  const other = "openai/备用模型";
  const input = { prompt: "诊断卡顿", model: first, autoModel: true };
  const decide = async (data: Partial<ChatRequest>) =>
    (await run(data)).find((e) => e.type === "route")?.decision;
  try {
    expect((await save("local/missing")).statusCode).toBe(400);
    expect((await save(fixtureRoute, "local/other")).statusCode).toBe(400);
    expect((await save(fixtureRoute, other)).json().facilities.router).toBe(fixtureRoute);
    expect((await save()).json().facilities.autoModel).toBe(other);
    expect(publicFacilities(false).router).toBeUndefined();
    expect(publicFacilities(false).autoModel).toBe(other);
    expect(await decide(input)).toMatchObject({ source: "fixed", model: other, auto: true });
    expect(await decide({ ...input, tools: ["web"] })).toMatchObject({
      source: "intent",
      model: other,
      web: "off",
    });
    expect(await decide({ ...input, autoModel: false })).toMatchObject({
      model: first,
      auto: false,
    });
    expect((await save("off", first)).statusCode).toBe(200);
    expect(await decide({ ...input, model: other, tools: ["web"] })).toMatchObject({
      source: "fixed",
      model: first,
    });
    await saveConfig("facilities", { ...initial, autoModel: "invalid/removed" });
    await expect(run(input)).rejects.toThrow("Auto 模型暂不可用");
  } finally {
    await saveConfig("facilities", initial);
  }
});

it("系统服务密钥池只向管理端返回数量，旧版逗号配置可逐个保留，换地址不可复用", async () => {
  const { facilities, publicFacilities } = await import("./catalog");
  const { saveConfig } = await import("./db");
  const initial = facilities();
  const speech = {
    provider: "openai",
    model: "tts",
    voice: "alloy",
    language: "Auto",
    endpoint: "https://speech.example.org/v1/audio/speech",
  };
  const put = (revision: number, updates: object) =>
    app.inject({
      url: "/api/admin/services",
      method: "PUT",
      headers,
      payload: { revision, title: "", translation: "", search: {}, speech, ...updates },
    });
  try {
    const first = await put(publicFacilities(true).revision, {
      search: { tavily: "fixture-secret-a,fixture-secret-b" },
      keyPools: {
        speech: ["fixture-secret-a", "fixture-secret-b"],
        firecrawl: ["fixture-secret-c", "fixture-secret-d"],
        analysis: ["fixture-secret-e"],
      },
    });
    expect(first.statusCode).toBe(200);
    expect(first.body).not.toContain("fixture-secret");
    const { keyCounts, revision } = first.json().facilities;
    expect(keyCounts).toEqual({ speech: 2, tavily: 2, firecrawl: 2, analysis: 1 });
    expect((await app.inject({ url: "/api/bootstrap", headers })).body).not.toMatch(
      /keyCounts|fixture-secret/,
    );
    const move = { speech: { ...speech, endpoint: "https://another.example.org/v1/audio/speech" } };
    expect((await put(revision, move)).statusCode).toBe(400);
    expect((await put(revision, { ...move, keyPools: { speech: [0, "new"] } })).statusCode).toBe(
      400,
    );
    expect((await put(revision, { keyPools: { tavily: [2] } })).statusCode).toBe(409);
    const next = await put(revision, {
      ...move,
      keyPools: { speech: ["fixture-secret-f"], tavily: [1, "fixture-secret-d", 1], firecrawl: [] },
    });
    expect(next.statusCode).toBe(200);
    expect(next.body).not.toContain("fixture-secret");
    expect(facilities().search).toEqual({
      tavily: "fixture-secret-b,fixture-secret-d",
      firecrawl: "",
    });
    expect(facilities().analysis).toBe("fixture-secret-e");
    expect((await put(revision, { keyPools: { analysis: [] } })).statusCode).toBe(409);
  } finally {
    await saveConfig("facilities", initial);
  }
});
