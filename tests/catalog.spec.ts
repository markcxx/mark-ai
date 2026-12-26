import { test, expect, button, click } from "./helpers";

test("模型库、个人设置和输入框只显示厂商，同名模型只出现一次", async ({ page: p }) => {
  const leaks = /本地验证|私有中转渠道|mirror\/|local\/|260701|fixture-token-local-only/;
  const loaded: string[] = [];
  p.on("request", (req) => {
    if (req.url().includes("/api/admin/")) loaded.push(req.url());
  });
  await p.goto("/models");
  const group = p.locator('.model-family[aria-label="DeepSeek"]');
  await expect(group.locator(".model-row")).toHaveCount(1);
  await expect(p.locator(".library")).not.toContainText(leaks);
  await group.locator("summary").click();
  await expect(group.locator(".model-row")).toBeHidden();
  await p.getByLabel("搜索模型或厂商").fill("深度求索");
  await expect(group.locator(".model-row")).toBeVisible();
  await p.getByLabel("搜索模型或厂商").clear();
  await click(p, /筛选厂商，/);
  await p.getByRole("menuitem", { name: "DeepSeek" }).click();
  await expect(p.locator(".model-family")).toHaveCount(1);
  await p.getByLabel("搜索模型或厂商").fill("deepseek 4.1");
  await expect(group).toContainText("DeepSeek V4.1 Flash");
  await click(p, "收藏 DeepSeek V4.1 Flash");
  await click(p, "收藏");
  await group.getByRole("button", { name: "使用", exact: true }).click();
  await expect(button(p, /^选择模型/)).toHaveAccessibleName(/DeepSeek V4.1 Flash/);
  await click(p, /^选择模型/);
  const selection = p.locator(".model-browser");
  await expect(selection).not.toContainText(leaks);
  await selection.getByRole("button", { name: "DeepSeek", exact: true }).click();
  await expect(selection.locator(".model-option")).toHaveCount(1);
  await p.getByLabel("搜索模型", { exact: true }).fill("深度求索");
  await expect(selection.locator(".model-option")).toHaveCount(1);
  await p.keyboard.press("Escape");
  await p.goto("/settings/providers");
  await expect(p.locator(".provider-gallery")).toContainText("DeepSeek");
  await expect(p.locator(".provider-gallery")).not.toContainText(leaks);
  await p.getByRole("switch", { name: "在工作台启用 DeepSeek" }).click();
  await expect(p.getByRole("switch", { name: "在工作台启用 DeepSeek" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(loaded).toEqual([]);
});

test("后台展开真实备用线路，按渠道实测工具并在刷新后保留，工作台不含测试数据", async ({
  page: p,
}) => {
  await p.goto("/admin/catalog");
  const line = p.locator(".route-index details").filter({ hasText: "DeepSeek V4.1 Flash" });
  await expect(line.locator("summary")).toContainText("2 条线路");
  await line.locator("summary").click();
  const targets = line.locator(".route-target");
  await expect(targets).toHaveCount(2);
  await expect(targets.first()).toContainText("首选");
  await expect(targets.last()).toContainText("私有中转渠道");
  await targets.last().getByRole("button", { name: "测试 DeepSeek V4.1 Flash 260701" }).click();
  await p.getByRole("menuitem", { name: /验证工具调用/ }).click();
  await expect(targets.last().locator(".model-evidence .verified")).toContainText("工具");
  await p.reload();
  await line.locator("summary").click();
  await expect(targets.last().locator(".model-evidence .verified")).toContainText("工具");
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 750 });
    await expect(targets.last().getByRole("button", { name: /配置/ })).toBeVisible();
    expect(await line.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  const data = await (await p.request.get("/api/public/models")).json();
  expect(data).not.toHaveProperty("checks");
  expect(data).not.toHaveProperty("routes");
  expect(data).not.toHaveProperty("channels");
  expect(JSON.stringify(data)).not.toMatch(
    /私有中转渠道|mirror\/|local\/|260701|fixture-token-local-only/,
  );
});

test("窄屏模型筛选与清空搜索不互相遮盖", async ({ page: p }) => {
  await p.goto("/models");
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 730 });
    const input = p.getByLabel("搜索模型或厂商");
    await input.fill("DeepSeek");
    const clear = button(p, "清空筛选");
    const rect = await clear.boundingBox(),
      filter = await button(p, /筛选厂商，/).boundingBox();
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(filter!.x);
    await clear.click();
    await expect(input).toHaveValue("");
    const overflow = await p
      .locator(".library-scroll")
      .evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});

test("厂商超过一屏仍保持单列，支持键盘选择和从详情返回", async ({ page: p }) => {
  await p.route("**/api/bootstrap", async (route) => {
    const result = await route.fetch();
    const payload = await result.json();
    const { providers } = payload.catalog;
    const [original] = providers;
    for (let i = 0; i < 12; i++) {
      providers.push({
        ...original,
        id: "group-" + i,
        name: "品牌 " + i,
        models: [
          { ...original.models[0], id: "brand/" + i, family: "品牌 " + i, name: "型号 " + i },
        ],
      });
    }
    await route.fulfill({ response: result, json: payload });
  });
  await p.goto("/");
  await click(p, /^选择模型/);
  const rail = p.getByRole("group", { name: "按厂商筛选模型" });
  const last = rail.getByRole("button", { name: "品牌 11" });
  for (const width of [1440, 390, 320]) {
    await p.setViewportSize({ width, height: 736 });
    await expect(last).toBeAttached();
    const layout = await rail.evaluate((n) => ({
      x: new Set([...n.querySelectorAll("button")].map((b) => b.offsetLeft)).size,
      overflow: n.scrollHeight > n.clientHeight && n.scrollWidth <= n.clientWidth,
    }));
    expect(layout).toEqual({ x: 1, overflow: true });
    await rail.getByRole("button", { name: "全部" }).press("End");
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.95 });
    await last.click();
    await expect(p.locator(".model-option")).toHaveCount(1);
    if (width >= 768) await p.locator(".model-option").hover();
    await click(p, "查看 型号 11 详情");
    await click(p, /返回模型列表/);
    await expect(last).toHaveAttribute("aria-pressed", "true");
    await expect(last).toBeInViewport({ ratio: 0.95 });
  }
});
