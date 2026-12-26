import { expect, test as base, type Page } from "@playwright/test";

export async function member(page: Page, name?: string) {
  const secret = process.env.MARKAI_E2E_TOKEN;
  if (!secret || !process.env.MARKAI_E2E_URL)
    throw Error("请通过 npm run test:e2e 启动独立测试环境");
  const res = await page.request.post("/api/test-fixtures", {
    headers: { "x-markai": "workspace", "x-test-id": secret },
    data: { name },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as { email: string; password: string };
}
export const test = base.extend({
  page: async ({ page, baseURL }, run) => {
    await member(page);
    await page.route("https://avatars.example.test/avatars/workbench/*", async (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1);
      const response = await page.request.get(baseURL + "/api/test-avatars/" + id);
      await route.fulfill({ response });
    });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run(page);
    expect(errors).toEqual([]);
  },
});
export async function ask(p: Page, prompt: string, wait = true) {
  await input(p).fill(prompt);
  await button(p, /^发送消息/)
    .first()
    .click();
  if (wait) await complete(p);
}
export { expect };
export const button = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
export const click = async (p: Page, name: string | RegExp) => {
  const target = button(p, name)
    .or(p.getByRole("link", { name, exact: typeof name === "string" }))
    .first();
  if (
    typeof name === "string" &&
    ["复制回复", "回复操作", "上一版", "下一版", "重新生成"].includes(name)
  ) {
    await target.scrollIntoViewIfNeeded();
    const rect = await target.boundingBox();
    if (rect) await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  }
  await target.click();
};
export const menu = async (p: Page, name: string) =>
  p.getByRole("menuitem", { name, exact: true }).click();
export const history = async (p: Page, title: string) => {
  const topic = p.locator(".session-open").filter({ hasText: title }).first();
  if (!(await topic.isVisible()))
    await p.locator(".more-history").filter({ hasText: "更多" }).click();
  await topic.click();
};
export const toggleRecent = async (p: Page) => {
  await click(p, "自定义首页");
  await p.getByRole("switch", { name: "最近记录" }).click();
  await p.keyboard.press("Escape");
};
export const input = (p: Page) => p.getByRole("textbox", { name: "消息输入框" });
export async function complete(p: Page) {
  await expect(p.locator(".response").last()).toBeVisible();
  await expect(p.locator(".stop-button")).toHaveCount(0, { timeout: 15000 });
  await expect(
    p.locator(".response").last().getByRole("button", { name: "复制回复" }),
  ).toBeVisible();
}
