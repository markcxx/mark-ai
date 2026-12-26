import { expect, test, button, click, input, complete } from "./helpers";
test("齿轮入口，桌面联网快捷开关、悬停选项与思考强度", async ({ page: p }) => {
  await p.goto("/");
  for (const label of ["自定义首页", "设置"])
    await expect(button(p, label).locator("svg")).toHaveClass(/lucide-settings\b/);
  const search = button(p, "联网搜索");
  await expect(search.locator("svg")).toHaveClass(/globe-off/);
  await search.click();
  await expect(search).toHaveAttribute("aria-pressed", "true");
  await expect(search.locator("svg")).toHaveClass(/lucide-globe$/);
  await p.mouse.move(5, 5);
  await search.hover();
  await click(p, /始终搜索/);
  await expect(search).toContainText("联网搜索");
  const think = button(p, /^思考模式/);
  await expect(think.locator("svg")).toHaveClass(/lucide-atom/);
  await think.click();
  await click(p, /^深度思考/);
  await expect(think).toHaveAttribute("aria-pressed", "true");
  await input(p).fill("早上好");
  await search.click();
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, /^发送消息/);
  const body = (await req).postDataJSON();
  expect(body.tools).not.toContain("web");
  expect(body.sampling.thinking).toBe("deep");
  await complete(p);
});
test("键盘补全句中的助理和技能，保留后文。允许同时粘贴多个命令", async ({ page: p }) => {
  await p.goto("/");
  const box = input(p);
  await box.fill("请 @哈分析这张图");
  for (let i = 0; i < 5; i++) await box.press("ArrowLeft");
  await expect(p.getByRole("option").first()).toContainText("哈基米");
  await box.press("Tab");
  await expect(box).toHaveValue("请 @哈基米 分析这张图");
  await expect.poll(() => box.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(7);
  await box.fill("请 /calc判断");
  await box.press("ArrowLeft");
  await box.press("ArrowLeft");
  await expect(p.getByRole("option").first()).toContainText("计算器");
  await box.press("Enter");
  await expect(box).toHaveValue("请 判断");
  await box.fill("/calculator /web 计算 3+2");
  await expect(box).toHaveValue("计算 3+2");
  await expect(button(p, "移除技能 计算器")).toHaveCount(1);
  await expect(button(p, "联网搜索")).toHaveAttribute("aria-pressed", "true");
  await box.fill("https://example.com/test");
  await expect(p.getByRole("listbox")).toHaveCount(0);
});
test("导入 Markdown 技能，菜单勾选与指令相互同步并送给模型", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "技能中心");
  await click(p, "新建技能");
  await p
    .getByRole("dialog")
    .locator("input[type=file]")
    .setInputFiles({
      name: "SKILL.md",
      mimeType: "text/markdown",
      buffer: Buffer.from(
        "---\nname: proof\ndescription: 校对文稿\n---\n指出文中的笔误并给出修正版",
      ),
    });
  await p.getByRole("dialog").getByRole("textbox", { name: "技能名称", exact: true }).fill("校对");
  await expect(p.getByLabel("快捷命令")).toHaveValue("proof");
  await click(p, "保存技能");
  await click(p, "新对话");
  await input(p).fill("/proof 检查文稿");
  await expect(input(p)).toHaveValue("检查文稿");
  await click(p, /^对话技能/);
  const switcher = p.getByRole("switch", { name: "校对" });
  await expect(switcher).toHaveAttribute("aria-checked", "true");
  await switcher.click();
  await expect(switcher).toHaveAttribute("aria-checked", "false");
  await switcher.click();
  await p.keyboard.press("Escape");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, /^发送消息/);
  const body = (await req).postDataJSON();
  expect(body.system).toContain("指出文中的笔误并给出修正版");
  expect(body.prompt).toBe("检查文稿");
  await complete(p);
  await p.reload();
  await expect(button(p, "移除技能 校对")).toBeVisible();
});
test.describe("触屏", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const width of [320, 390])
    test(width + "px 输入框按钮可达", async ({ page: p }) => {
      await p.setViewportSize({ width, height: 744 });
      await p.goto("/");
      const search = button(p, "联网搜索"),
        think = button(p, /^思考模式/);
      await search.tap();
      await button(p, /始终搜索/).tap();
      await expect(search).toHaveAttribute("aria-pressed", "true");
      await think.tap();
      await button(p, /^深度思考/).tap();
      await expect(think).toHaveAttribute("aria-pressed", "true");
      await input(p).fill("/");
      await expect(p.locator(".home-quick")).toBeHidden();
      await input(p).fill("/calc");
      await p.getByRole("option").first().tap();
      await expect(button(p, "移除技能 计算器")).toBeVisible();
      await expect(p.locator(".home-quick")).toBeVisible();
      await input(p).fill("提问");
      const bar = p.locator(".composer-bar");
      await expect
        .poll(() => bar.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBeLessThanOrEqual(1);
      await expect(button(p, /^发送消息/)).toBeInViewport();
    });
});
test("方向键选取技能时对应的选项保持高亮并自动滚动", async ({ page: p }) => {
  await p.goto("/");
  const box = input(p);
  await box.fill("/");
  const list = p.getByRole("listbox", { name: "加载技能" });
  await expect(list).toBeVisible();
  await box.press("ArrowUp");
  const current = list.getByRole("option", { selected: true });
  await expect(current).toContainText("/canvas");
  await expect(current).toBeInViewport();
  await expect(current).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(box).toHaveAttribute(
    "aria-activedescendant",
    (await current.getAttribute("id")) ?? "",
  );
  await box.press("Enter");
  await expect(button(p, "移除技能 网页预览")).toBeVisible();
  await expect(box).toBeFocused();
});
