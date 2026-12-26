import { type Page } from "@playwright/test";
import { test, expect, button, input, ask, complete } from "./helpers";

test("个人头像、全新折带 M 标识和输入框上的小浣熊各自独立", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".workspace-identity")).toContainText("MC");
  await expect(page.locator(".workspace-identity img,.workspace-identity .brand")).toHaveCount(0);
  await expect(page.locator("link[rel=icon]")).toHaveAttribute("href", "/images/markai-fold.svg");
  await expect(page.locator("link[rel=apple-touch-icon]")).toHaveAttribute(
    "href",
    "/apple-touch-icon.png",
  );
  for (const path of ["/images/markai-fold.svg", "/favicon.ico", "/apple-touch-icon.png"]) {
    const response = await page.request.get(path);
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toMatch(/^image\//);
  }
  await expect(page.locator(".welcome-heading .brand img")).toHaveAttribute(
    "src",
    "/images/markai-fold.svg",
  );
  await expect(page.locator("html")).toHaveAttribute("data-actions", "hover");
  await expect(page.locator('img[src*="/media/agents/"]')).toHaveCount(4);
  await verifyGuide(page);
});
test("时间与复制按钮逐条悬停显示，鼠标移动和打开菜单时不闪断", async ({ page }) => {
  await page.goto("/");
  await ask(page, "早上好");
  await page.mouse.move(50, 30);
  const question = page.locator(".user-actions");
  const actions = page.locator(".response .message-actions");
  const clock = page.locator(".assistant-heading time");
  const content = page.locator(".answer-body");
  await expect(actions).toHaveCSS("opacity", "0");
  await expect(actions).toHaveCSS("pointer-events", "none");
  await expect(clock).toHaveCSS("opacity", "0");
  await expect(question).toHaveCSS("opacity", "0");
  const box = await content.boundingBox();
  // The question column shrinks to the content on desktop. Move relative to
  // the rendered bubble and verify a full leave-and-return cycle.
  const bubble = page.locator(".bubble");
  await bubble.hover();
  await expect(question).toHaveCSS("opacity", "1");
  const prompt = (await bubble.boundingBox())!;
  await page.mouse.move(prompt.x - 22, prompt.y + prompt.height / 2);
  await expect(question).toHaveCSS("pointer-events", "none");
  await expect(question).toHaveCSS("opacity", "0");
  await bubble.hover();
  await expect(question).toHaveCSS("opacity", "1");
  await expect(actions).toHaveCSS("opacity", "0");
  await button(page, "复制问题").hover();
  await expect(question).toHaveCSS("opacity", "1");
  await content.hover();
  await expect(question).toHaveCSS("opacity", "0");
  await expect(clock).toHaveCSS("opacity", "1");
  await expect(actions).toHaveCSS("opacity", "1");
  const turn = (await page.locator(".turn").boundingBox())!;
  await page.mouse.move(turn.x + turn.width - 12, box!.y + box!.height / 2);
  await expect(actions).toHaveCSS("opacity", "0");
  await expect(clock).toHaveCSS("opacity", "0");
  await content.hover();
  await expect(actions).toHaveCSS("opacity", "1");
  await button(page, "回复操作").click();
  await page.mouse.move(12, 16);
  await expect(actions).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(button(page, "回复操作")).toBeFocused();
  await expect(actions).toHaveCSS("opacity", "1");
  await page.mouse.move(14, 18);
  await expect(actions).toHaveCSS("opacity", "0");
  await expect(clock).toHaveCSS("opacity", "0");
  expect(await content.boundingBox()).toEqual(box);
  await page.keyboard.press("Shift+Tab");
  await expect(actions).toHaveCSS("opacity", "1");
});
test("单字提问可以斜向移至复制按钮，文字仍可选中", async ({ page }) => {
  await page.goto("/");
  await input(page).fill("好");
  await input(page).press("Enter");
  await complete(page);
  const bubble = page.locator(".bubble");
  const actions = page.locator(".user-actions");
  const copy = button(page, "复制问题");
  await bubble.hover();
  await expect(actions).toHaveCSS("opacity", "1");
  const from = (await bubble.boundingBox())!;
  const to = (await copy.boundingBox())!;
  const x = to.x + to.width / 2;
  const y = to.y + to.height / 2;
  expect(x).toBeLessThan(from.x);
  await page.mouse.move(x, y, { steps: 16 });
  await expect(actions).toHaveCSS("pointer-events", "auto");
  expect(await copy.evaluate((el) => el.matches(":hover"))).toBe(true);
  await page.mouse.move(from.x + 6, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width - 7, from.y + from.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe("好");
});

test.describe("触摸屏无需悬停", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("时间、复制与操作菜单始终可触达", async ({ page }) => {
    await page.goto("/");
    await ask(page, "早上好");
    for (const selector of [
      ".user-actions",
      ".response .message-actions",
      ".assistant-heading time",
    ])
      await expect(page.locator(selector)).toHaveCSS("opacity", "1");
    await button(page, "回复操作").tap();
    await expect(page.getByRole("menuitem", { name: "引用", exact: true })).toBeVisible();
  });
});

async function verifyGuide(page: Page) {
  const mascot = page.locator(".guide-left img");
  await expect(mascot).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const box = await mascot.boundingBox();
  const input = await page.locator(".welcome-composer").boundingBox();
  expect(Math.abs(box!.y + box!.height - input!.y)).toBeLessThanOrEqual(6);
  expect(box!.x - input!.x).toBeLessThan(35);
  await mascot.locator("..").click();
  await page.locator(".guide-list").getByText("克洛蒂").click();
  await expect(page).toHaveURL(/agent\/claude$/);
  await expect(page.locator(".workspace-guide")).toHaveCount(0);
}
test("移动端小浣熊仍在输入框上沿，常用模型独立横向滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const options = page.locator(".shelf-options button");
  await expect(options.first()).toBeVisible();
  expect(
    await options.evaluateAll((items) => items.every((el) => el.scrollWidth <= el.clientWidth + 1)),
  ).toBe(true);
  await verifyGuide(page);
});
