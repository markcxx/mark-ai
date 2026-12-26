import { test, expect, ask, input } from "./helpers";
import type { Page } from "@playwright/test";

async function serverDrafts(page: Page) {
  const res = await page.request.get("/api/documents/drafts");
  if (res.status() === 404) return {};
  return (await res.json()).data.drafts;
}

test("同时编辑不同对话的草稿，后保存的标签页保留另一页的内容", async ({ page }) => {
  await page.goto("/");
  await ask(page, "第一次提问");
  const key = new URL(page.url()).pathname.split("/").at(-1)!;
  const other = await page.context().newPage();
  try {
    await other.goto("/");
    await expect(input(other)).toBeEditable();
    await input(page).fill("原对话的问题");
    await expect.poll(async () => (await serverDrafts(page))[key]?.text).toBe("原对话的问题");
    await input(other).fill("首页草稿");
    await expect.poll(async () => (await serverDrafts(page)).new?.text).toBe("首页草稿");
    await input(other).fill("第二次首页草稿");
    await expect
      .poll(async () => await serverDrafts(page))
      .toMatchObject({
        new: { text: "第二次首页草稿" },
        [key]: { text: "原对话的问题" },
      });
    await input(page).fill("另一窗口的第二次修改");
    await expect
      .poll(async () => await serverDrafts(page))
      .toMatchObject({
        new: { text: "第二次首页草稿" },
        [key]: { text: "另一窗口的第二次修改" },
      });
    await Promise.all([page.reload(), other.reload()]);
    await expect(input(page)).toHaveValue("另一窗口的第二次修改");
    await expect(input(other)).toHaveValue("第二次首页草稿");
  } finally {
    await other.close();
  }
});

test("两页修改同一个草稿时提示冲突，保留未发送的文字，绝不静默覆盖", async ({ page }) => {
  const other = await page.context().newPage();
  try {
    await Promise.all([page.goto("/"), other.goto("/")]);
    await expect(input(other)).toBeEditable();
    await input(page).fill("已经保存的文字");
    await expect.poll(async () => (await serverDrafts(page)).new?.text).toBe("已经保存的文字");
    await input(other).fill("另一份草稿");
    await expect(other.getByText(/另一个窗口已修改/)).toBeVisible();
    await expect(input(other)).toHaveValue("另一份草稿");
    expect((await serverDrafts(other)).new?.text).toBe("已经保存的文字");
  } finally {
    await other.close();
  }
});
