import { ask, click, expect, test, button } from "./helpers";

test("Auto 使用站点指定的型号，关闭联网时不做分类，深度思考也不升档", async ({ page: p }) => {
  await p.goto("/");
  await click(p, /^思考模式/);
  await click(p, /^深度思考/);
  const request = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "诊断卡顿");
  const body = (await request).postDataJSON();
  expect(body).toMatchObject({
    autoModel: true,
    model: "deepseek/deepseek-v4.1-flash",
    sampling: { thinking: "deep" },
  });
  expect(body.tools).not.toContain("web");
  expect(body).not.toHaveProperty("candidates");
  const heading = p.locator(".assistant-heading").last();
  await expect(heading).toContainText("DeepSeek V4.1 Flash");
  await click(p, "查看本轮判断");
  const info = p.locator(".routing-info");
  await expect(info).toContainText("站点指定");
  await expect(info).toContainText("已关闭");
  await p.keyboard.press("Escape");
  await expect
    .poll(async () =>
      JSON.stringify((await (await p.request.get("/api/bootstrap")).json()).docs).includes(
        '"auto":true',
      ),
    )
    .toBe(true);
  await p.reload();
  await expect(heading).toContainText("DeepSeek V4.1 Flash");
  await click(p, "联网搜索");
  await ask(p, "继续上一次");
  await expect(heading).toContainText("DeepSeek V4.1 Flash");
  await p.setViewportSize({ width: 390, height: 844 });
  await heading.getByRole("button", { name: "查看本轮判断" }).click();
  await expect(info).toContainText("站点指定");
  await expect(info).toContainText("本轮无需检索");
  await expect(info).toBeInViewport();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
});
test("首页与会话选择器始终显示实际模型图标，切换和刷新后同步", async ({ page: p }) => {
  await p.goto("/");
  const trigger = button(p, /^选择模型/);
  const icon = trigger.locator(".model-icon");
  const logo = () =>
    icon.evaluate((el) => el.getAttribute("src") || getComputedStyle(el).maskImage);
  await expect(trigger).toHaveAccessibleName(/Auto.*DeepSeek/);
  await expect(icon).toBeVisible();
  expect(await logo()).toContain("deepseek");
  await trigger.click();
  await p.getByLabel("搜索模型", { exact: true }).fill("备用模型");
  await p.locator(".model-pick").filter({ hasText: "备用模型" }).click();
  await expect(trigger).toHaveAccessibleName(/备用模型/);
  await expect(icon).toBeVisible();
  expect(await logo()).toContain("openai");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "你好你是谁");
  expect((await req).postDataJSON()).toMatchObject({ autoModel: false, model: "openai/备用模型" });
  await expect(p.locator(".assistant-heading").last()).toContainText("备用模型");
  await trigger.click();
  await p.locator(".auto-option").click();
  await expect(trigger).toHaveAccessibleName(/Auto.*DeepSeek/);
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    await expect(icon).toBeVisible();
    expect(await logo()).toContain("deepseek");
    await expect(icon).toBeInViewport({ ratio: 1 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  }
});
test("搜索判断失效回退，取消后不开始回答", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "联网搜索");
  await ask(p, "无效分类");
  await click(p, "查看本轮判断");
  await expect(p.locator(".routing-info")).toContainText("已回退到本地规则");
  await p.keyboard.press("Escape");
  await ask(p, "等待分类", false);
  await expect(p.locator(".assistant-heading").last()).toContainText("DeepSeek V4.1 Flash");
  await p.locator(".stop-button").click();
  await expect(p.locator(".response").last()).not.toContainText("新的一天");
  await expect(button(p, "继续生成")).toBeVisible();
});
test("后台绑定与联网判断互相独立，个人只能控制是否调用联网判断", async ({ page: p }) => {
  await p.goto("/admin/facilities");
  await expect(button(p, "Auto 对话模型")).toContainText("DeepSeek V4.1 Flash");
  await click(p, "Auto 对话模型");
  const list = p.locator(".model-finder");
  await expect(list).not.toContainText("图片测试模型");
  await expect(list.locator(".menu-item").filter({ hasText: "DeepSeek V4.1 Flash" })).toHaveCount(
    1,
  );
  await p.keyboard.press("Escape");
  await click(p, "联网判断模型");
  await expect(p.getByText("停用 · 仅用本地规则")).toBeVisible();
  await p.keyboard.press("Escape");
  await p.goto("/settings/models");
  const enabled = p.getByRole("switch", { name: "联网判断" });
  await expect(enabled).toBeChecked();
  await enabled.click();
  await click(p, "关闭设置");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, "联网搜索");
  await ask(p, "诊断卡顿");
  expect((await req).postDataJSON().intentRouting).toBe(false);
  await click(p, "查看本轮判断");
  await expect(p.locator(".routing-info")).toContainText("站点指定");
});
