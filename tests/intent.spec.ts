import { ask, click, expect, test, button } from "./helpers";

test("Auto 开启深度思考且关闭搜索时，问候仍经过分类并由轻量模型回答", async ({ page: p }) => {
  await p.goto("/");
  await click(p, /^思考模式/);
  await click(p, /^深度思考/);
  const sent = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "你好你是谁");
  const body = (await sent).postDataJSON();
  expect(body.tools).not.toContain("web");
  expect(body.sampling.thinking).toBe("deep");
  expect(body.candidates.simple).toBe("deepseek/deepseek-v4.1-flash");
  expect(body.candidates.general).not.toBe(body.candidates.simple);
  expect(body.model).toBe(body.candidates.simple);
  await expect(p.locator(".assistant-heading").last()).toContainText("DeepSeek V4.1 Flash");
  await click(p, "查看本轮判断");
  const detail = p.locator(".routing-info");
  await expect(detail).toContainText("日常问答");
  await expect(detail).toContainText("已关闭");
});

test("Auto 按分类改用实际回答模型，搜索随意图关闭，刷新和追问保留选择", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "联网搜索");
  const sent = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "诊断卡顿");
  const body = (await sent).postDataJSON();
  expect(body.candidates.code).not.toBe(body.model);
  const heading = p.locator(".assistant-heading").last();
  await expect(heading).toContainText(body.candidates.code.split("/")[1]);
  await click(p, "查看本轮判断");
  const detail = p.locator(".routing-info");
  await expect(detail).toContainText("编程与调试");
  await expect(detail).toContainText("本轮无需检索");
  await p.keyboard.press("Escape");
  await expect
    .poll(async () =>
      JSON.stringify((await (await p.request.get("/api/bootstrap")).json()).docs).includes(
        '"task":"code"',
      ),
    )
    .toBe(true);
  await p.reload();
  await expect(heading).toContainText(body.candidates.code.split("/")[1]);
  await ask(p, "继续上一次");
  await expect(heading).toContainText(body.candidates.code.split("/")[1]);
  await p.setViewportSize({ width: 390, height: 844 });
  await heading.getByRole("button", { name: "查看本轮判断" }).click();
  await expect(detail).toContainText("接续上文");
  await expect(detail).toBeInViewport();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
});
test("无效分类回退，停止分类不会开始输出", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "无效分类");
  await click(p, "查看本轮判断");
  await expect(p.locator(".routing-info")).toContainText("已回退到本地规则");
  await p.keyboard.press("Escape");
  await ask(p, "等待分类", false);
  await expect(p.locator(".assistant-heading").last()).toContainText("正在选择模型");
  await p.locator(".stop-button").click();
  await expect(p.locator(".response").last()).not.toContainText("新的一天");
  await expect(button(p, "继续生成")).toBeVisible();
});
test("个人和全站设置都有意图判断入口", async ({ page: p }) => {
  await p.goto("/admin/facilities");
  await expect(button(p, "意图判断模型")).toContainText("DeepSeek V4.1 Flash");
  await click(p, "意图判断模型");
  await expect(p.getByText("停用 · 仅用本地规则")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.goto("/settings/models");
  const enabled = p.getByRole("switch", { name: "轻量模型判断意图" });
  await expect(enabled).toBeChecked();
  await enabled.click();
  await click(p, "关闭设置");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "诊断卡顿");
  expect((await req).postDataJSON().intentRouting).toBe(false);
  await click(p, "查看本轮判断");
  await expect(p.locator(".routing-info")).toContainText("按当前设置选择");
});
