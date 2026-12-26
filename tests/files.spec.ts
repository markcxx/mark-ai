import { expect, test, ask, button, click, input, menu } from "./helpers";
import type { Page } from "@playwright/test";
async function upload(p: Page, filename: string, body: string) {
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: filename, mimeType: "text/plain", buffer: Buffer.from(body) });
  await expect(p.locator(".draft-files")).toContainText(filename);
}
test("问答分享只下载勾选的附件，撤销后同步失效", async ({ page: p, browser }) => {
  await p.goto("/");
  await upload(p, "允许.txt", "可以分享的内容");
  await upload(p, "个人草稿.txt", "这份不公开");
  await ask(p, "保密的提问");
  await click(p, "分享对话");
  await expect(p.getByRole("combobox", { name: "链接有效期" })).toContainText("7 天");
  const allowed = p.getByRole("checkbox", { name: "允许.txt" });
  await expect(allowed).not.toBeChecked();
  await p.getByRole("switch", { name: "包含提问" }).click();
  await expect(p.locator(".snapshot")).not.toContainText("保密的提问");
  await expect(p.locator(".snapshot h1")).toHaveText("MarkAI 对话");
  await expect(allowed).toHaveCount(0);
  await p.getByRole("switch", { name: "包含提问" }).click();
  await allowed.check();
  await click(p, "创建公开链接");
  const link = await p.getByLabel("公开链接", { exact: true }).inputValue();
  const guest = await browser.newPage();
  try {
    await guest.goto(link);
    await expect(guest.locator(".shared-page")).toContainText("允许.txt");
    await expect(guest.locator(".shared-page")).not.toContainText("个人草稿");
    const fileUrl = await guest
      .getByRole("link", { name: /允许.txt/ })
      .evaluate((el: HTMLAnchorElement) => el.href);
    const body = await guest.request.get(fileUrl);
    expect(body.ok()).toBe(true);
    expect(await body.text()).toBe("可以分享的内容");
    expect(body.headers()["content-disposition"]).toContain("attachment");
    await p.goto("/settings/shares");
    await click(p, "撤销分享");
    await p.getByRole("dialog").getByRole("button", { name: "撤销分享" }).click();
    await expect(p.getByText("还没有分享链接")).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("alert")).toContainText("已撤销");
    expect((await guest.request.get(fileUrl)).status()).toBe(404);
  } finally {
    await guest.close();
  }
});
test("HTML 预览在隔离框中渲染，草稿保留", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "预览网页");
  await expect(p.frameLocator("iframe").first().locator("h1")).toHaveText("报告标题");
  expect(await p.locator("iframe").first().getAttribute("sandbox")).not.toContain(
    "allow-same-origin",
  );
  await input(p).fill("新草稿");
  await expect(input(p)).toHaveValue("新草稿");
});
test("Mermaid、Shiki 和图表源码切换", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "渲染图表");
  const diagram = p.locator(".answer-body .diagram-image img");
  await expect(diagram).toBeVisible();
  await expect
    .poll(() => diagram.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(1);
  await button(p, "查看图表源码").first().click();
  await expect(p.locator(".answer-body .diagram-block")).toContainText("flowchart LR");
  await expect(p.locator(".answer-body")).toContainText("const name");
  await button(p, "显示图表").first().click();
  await expect(diagram).toBeVisible();
});
test("删除失败时文件保留，成功后历史不再可点且关闭已分享附件", async ({ page: p, browser }) => {
  await p.goto("/");
  await upload(p, "文稿.txt", "私有文稿");
  await ask(p, "文稿中的内容");
  const chat = p.url();
  await click(p, "分享对话");
  await p.getByRole("checkbox", { name: "文稿.txt" }).check();
  await click(p, "创建公开链接");
  const link = await p.getByLabel("公开链接", { exact: true }).inputValue();
  const guest = await browser.newPage();
  try {
    await guest.goto(link);
    const shared = guest.getByRole("link", { name: /文稿.txt/ });
    const file = await shared.evaluate((el: HTMLAnchorElement) => el.href);
    await p.keyboard.press("Escape");
    await click(p, "文件库");
    const deleteFile = async () => {
      await p.locator(".library-file").filter({ hasText: "文稿.txt" }).hover();
      await click(p, "文稿.txt的操作");
      await menu(p, "删除文件");
      await click(p, "永久删除");
    };
    let fail = true;
    await p.route("**/api/files/*", (route) => {
      if (fail && route.request().method() === "DELETE") {
        fail = false;
        return route.fulfill({ status: 503, json: { message: "存储暂不可用" } });
      }
      return route.continue();
    });
    await deleteFile();
    await expect(p.getByText("存储暂不可用")).toBeVisible();
    await expect(button(p, "预览 文稿.txt")).toBeVisible();
    await deleteFile();
    await expect(p.getByText("已删除文件")).toBeVisible();
    await expect(button(p, "预览 文稿.txt")).toHaveCount(0);
    await guest.reload();
    await expect(guest.locator(".shared-page")).toContainText("文稿中的内容");
    await expect(shared).toHaveCount(0);
    expect((await guest.request.get(file)).status()).toBe(404);
    await p.goto(chat);
    await expect(p.getByText("文件已移除")).toBeVisible();
    await expect(button(p, "打开 文稿.txt")).toHaveCount(0);
    await ask(p, "继续讨论");
    await click(p, "分享对话");
    await expect(p.getByRole("checkbox", { name: "文稿.txt" })).toHaveCount(0);
  } finally {
    await guest.close();
  }
});
