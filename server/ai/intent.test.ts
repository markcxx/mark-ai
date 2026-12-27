import { beforeEach, expect, it, vi } from "vitest";
import { inputSchema, type ChatRequest } from "./validation";
import { decideChat, intentPrompt } from "./intent";

const { infer, log, settings } = vi.hoisted(() => ({
  infer: vi.fn(),
  log: vi.fn(async () => {}),
  settings: { router: "" },
}));
vi.mock("./complete", () => ({ generate: infer }));
vi.mock("./services", () => ({ recordUsage: log }));
vi.mock("../catalog", () => ({
  facilities: () => settings,
  defaultRouter: () => "flash",
  autoAnswerModel: () => "budget",
  routeFor: (id: string) => ({
    publicId: id,
    model: { image: id === "image", features: id === "textOnly" ? [] : ["工具"], name: id },
  }),
}));
const candidates = {
  simple: "simple",
  general: "general",
  code: "code",
  deep: "deep",
  follow: "follow",
};
const request = (changes: Partial<ChatRequest> = {}) =>
  inputSchema.parse({ model: "original", prompt: "这是本轮要求", ...changes });
const route = (changes: Partial<ChatRequest> = {}, signal = new AbortController().signal) =>
  decideChat("test", request(changes), signal);
const reply = (content: string) => ({ content, calls: [], input: 200, output: 10 });
beforeEach(() => {
  vi.clearAllMocks();
  settings.router = "";
  infer.mockResolvedValue(reply('{"web":true}'));
});
it.each(["你好你是谁", "分析复杂架构", "写一个编译器", "继续上文"])(
  "Auto 使用后台绑定，不为 %s 请求分类",
  async (prompt) => {
    const result = await route({
      autoModel: true,
      prompt,
      sampling: { stream: true, thinking: "deep", maxOutput: 8192 },
    });
    expect(result.decision).toMatchObject({
      auto: true,
      model: "budget",
      web: "off",
      source: "fixed",
    });
    expect(infer).not.toHaveBeenCalled();
  },
);
it("兼容旧版候选参数，不读取候选型号。手选和续写保留原模型", async () => {
  expect((await route({ candidates })).decision.model).toBe("budget");
  expect((await route({ autoModel: false })).decision.model).toBe("original");
  expect((await route({ autoModel: true, continuation: "上文" })).decision.model).toBe("original");
  expect(infer).not.toHaveBeenCalled();
});
it("轻量模型只判断联网，不替换站点指定型号，费用单独统计", async () => {
  const result = await route({ candidates, tools: ["web"] });
  expect(result.decision).toMatchObject({
    model: "budget",
    source: "intent",
    web: "optional",
  });
  expect(infer).toHaveBeenCalledTimes(1);
  expect(infer.mock.calls[0][0]).toMatchObject({
    route: { publicId: "flash" },
    options: { stream: false, thinking: "quick", maxOutput: 64 },
  });
  expect(infer.mock.calls[0][0].tools).toBeUndefined();
  expect(log).toHaveBeenCalledWith(
    "test",
    "flash",
    "intent",
    expect.objectContaining({ output: 10 }),
    expect.any(Number),
  );
});
it("手选型号保持不变，无工具时根据分类再预检索，自动搜索否决会覆盖表面时效词", async () => {
  expect((await route({ model: "textOnly", tools: ["web"] })).decision).toMatchObject({
    model: "textOnly",
    web: "before",
  });
  infer.mockResolvedValue(reply('{"web":false}'));
  expect(
    (await route({ prompt: "请写出今天新闻这几个字的拼音", tools: ["web"] })).decision,
  ).toMatchObject({ model: "original", web: "off" });
});
it("分类不能绕过拒绝联网，关闭联网或改变始终联网", async () => {
  expect(
    (await route({ candidates, tools: ["web"], prompt: "不要联网，只用我给的内容" })).decision.web,
  ).toBe("off");
  expect((await route({ candidates })).decision.web).toBe("off");
  infer.mockResolvedValue(reply('{"web":false}'));
  expect((await route({ candidates, tools: ["web"], searchMode: "always" })).decision.web).toBe(
    "before",
  );
});
it("续答、绘图、手选且不需要搜索决策、用户或站点停用时，跳过分类", async () => {
  await route();
  await route({ candidates, continuation: "上文", tools: ["web"] });
  await route({ candidates, model: "image", tools: ["draw"] });
  await route({ tools: ["web"], searchMode: "always" });
  await route({ candidates, intentRouting: false });
  settings.router = "off";
  await route({ candidates, tools: ["web"] });
  expect(infer).not.toHaveBeenCalled();
});
it.each([
  "not json",
  '{"task":"unknown","web":true}',
  '{"task":"code","web":false,"model":"foreign"}',
  '{"task":"deep","web":"no"}',
])("拒绝无效输出并使用本轮安全备选 %s", async (content) => {
  infer.mockResolvedValue(reply(content));
  expect(
    (await route({ candidates, tools: ["web"], prompt: "MarkAI是什么平台" })).decision,
  ).toMatchObject({ source: "fallback", model: "budget", web: "off" });
});
it("超时自动回退，用户取消不执行回答生成", async () => {
  const controller = new AbortController();
  infer.mockImplementation(
    async (_opts, signal: AbortSignal) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
      ),
  );
  const stopped = route({ autoModel: true, tools: ["web"] }, controller.signal);
  controller.abort();
  await expect(stopped).rejects.toMatchObject({ name: "AbortError" });
  const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => realTimeout(15));
  try {
    expect((await route({ autoModel: true, tools: ["web"] })).decision).toMatchObject({
      source: "fallback",
      model: "budget",
    });
    expect(timeout).toHaveBeenCalledWith(1800);
  } finally {
    timeout.mockRestore();
  }
});
it("只暴露必要问题片段，不转发历史回复、引用、系统、附件、地址参数和密钥", () => {
  const data = request({
    prompt:
      "引用内容\n> 机密一\n\n> 机密二\n\n那上海呢？ https://site.test/?key=private sk-fixture-123 test@example.org",
    history: [
      { role: "user", text: "更早私密提问" },
      { role: "user", text: "引用内容\n> 机密三\n\n北京天气如何" },
      { role: "assistant", text: "历史回复" },
    ],
    files: [crypto.randomUUID()],
    system: "隐私指令",
  });
  const encoded = intentPrompt(data);
  expect(encoded).not.toMatch(/私密|机密|隐私指令|private|历史回复|fixture|example/);
  expect(encoded).not.toContain(data.files[0]);
  expect(JSON.parse(encoded)).toMatchObject({
    previous: "北京天气如何",
    quoted: true,
    attachments: 1,
  });
  expect(
    JSON.parse(intentPrompt(request({ prompt: "甲".repeat(50000) + "末尾" }))).question,
  ).toHaveLength(961);
  const long = "https://site.test/?q=" + "x".repeat(1200) + "，帮我查页面发布日期";
  expect(JSON.parse(intentPrompt(request({ prompt: long }))).question).toBe(
    "[链接]，帮我查页面发布日期",
  );
});
