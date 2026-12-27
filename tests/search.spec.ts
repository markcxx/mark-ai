import type { Page } from "@playwright/test";
import type { ChatEvent } from "../shared/protocol";
import { ask, button, click, expect, test } from "./helpers";

async function research(p: Page) {
  const sources = ["docs.example.org", "example.org"].map((site, i) => ({
    id: String(i + 1),
    title: i ? "第二份文档" : "第一份文档",
    url: "https://" + site + "/intro",
    site,
    description:
      "### 章节 [入门](https://example.org/) **示例** " + "用于验证摘要截断的文档内容。".repeat(15),
    mark: "E",
    color: "#71717a",
  }));
  const images = ["a", "bad", "b"].map((name) => ({
    name,
    url: "https://images.example.org/" + name,
    previewUrl: "/api/web-image?test=" + name,
    alt: "图片" + name,
    width: 1200,
    height: 800,
  }));
  const events: ChatEvent[] = [
    { type: "reasoning", text: "检查" },
    { type: "reasoning", text: "问题的时效性" },
    { type: "sources", sources },
    {
      type: "step",
      done: true,
      step: {
        kind: "search",
        callId: "lookup",
        title: "已搜索 2 个来源",
        running: "检索中",
        detail: "示例",
        sourceIds: ["1", "2"],
        duration: 1,
      },
    },
    { type: "reasoning", text: "核对来源后整理结论" },
    { type: "block", block: { kind: "photos", items: images } },
    { type: "content", text: "请阅读文档 [1](#ref-1) 。" },
    { type: "done", duration: 1 },
  ];
  await p.route("https://images.example.org/*", (r) => r.abort());
  await p.route("**/api/web-image?*", async (r) =>
    r.request().url().endsWith("bad")
      ? r.abort()
      : r.fulfill({ path: "public/apple-touch-icon.png", contentType: "image/png" }),
  );
  await p.route("**/api/chat", (r) =>
    r.fulfill({
      contentType: "application/x-ndjson",
      body: events.map((e) => JSON.stringify(e)).join("\n") + "\n",
    }),
  );
  await p.goto("/");
  await ask(p, "资料链接");
}
test("正文引用悬停、摘要折叠、搜索过滤和反向定位", async ({ page: p }) => {
  await research(p);
  await p.locator("[data-citation]").hover();
  await expect(p.locator(".citation-preview")).toContainText("章节 入门 示例");
  await click(p, "查看所有来源");
  await expect(p.locator(".source-item")).toHaveCount(2);
  await expect(p.locator(".source-domain").first()).toHaveText("docs.example.org");
  await expect(p.locator(".source-item").first()).toHaveAttribute("data-focused", "true");
  await click(p, "展开摘要");
  await expect(button(p, "收起摘要")).toHaveAttribute("aria-expanded", "true");
  await click(p, /^已引用/);
  await expect(p.locator(".source-item")).toHaveCount(1);
  await p.getByRole("textbox", { name: "搜索来源" }).fill("第二");
  await expect(p.getByText("没有匹配的来源")).toBeVisible();
  await click(p, "清空来源搜索");
  await click(p, "定位正文引用 1");
  await expect(p.locator(".located-source")).toContainText("请阅读");
  await click(p, "关闭详情");
  await p.reload();
  await expect(p.locator(".trace-sources")).toContainText("2 个来源");
  const gallery = p.locator(".response .gallery");
  await expect(gallery.locator("button")).toHaveCount(2);
  await expect(gallery.locator("img").first()).toHaveAttribute("src", "/api/web-image?test=a");
});
test.describe("触屏查阅来源", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } });
  test("一次轻触展示预览，失败图片退出画廊，放大和关闭后留在来源面板", async ({ page: p }) => {
    await research(p);
    await p.locator("[data-citation]").tap();
    await expect(p.locator(".citation-preview")).toBeVisible();
    await button(p, "查看所有来源").tap();
    await button(p, /^图片/).tap();
    const tray = p.locator(".inspector .gallery");
    await expect(tray.locator("button")).toHaveCount(2);
    await tray.getByRole("button", { name: "放大查看图片a" }).tap();
    const overlay = p.locator(".pswp");
    await expect(overlay).toBeVisible();
    await expect(overlay.locator(".pswp__counter")).toHaveText("1 / 2");
    await expect
      .poll(() =>
        overlay
          .locator(".pswp__img")
          .first()
          .evaluate((el) => el.clientHeight === el.clientWidth),
      )
      .toBe(true);
    await expect(overlay).toHaveAttribute("data-interactive", "true");
    await overlay.locator(".pswp__button--close").tap();
    await expect(overlay).toHaveCount(0);
    await expect(tray).toBeVisible();
    await button(p, /^已引用/).tap();
    await button(p, "定位正文引用 1").tap();
    await expect(p.locator(".inspector")).toHaveCount(0);
    await expect(p.locator(".located-source")).toBeInViewport();
  });
});

test("工具前后的思考按原顺序呈现，能独立折叠，刷新后仍保留", async ({ page: p }) => {
  await research(p);
  const toggle = p.locator(".trace-toggle");
  async function verify() {
    await expect(toggle).toBeVisible();
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    const sequence = p.locator(".trace-body .thought-text, .trace-body .trace-step");
    await expect(sequence).toHaveText([
      "检查问题的时效性",
      /已搜索 2 个来源/,
      "核对来源后整理结论",
    ]);
    await p.locator(".trace-thought button").first().click();
    await expect(p.locator(".thought-text")).toHaveText(["核对来源后整理结论"]);
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
  }
  await verify();
  await expect
    .poll(async () =>
      JSON.stringify((await (await p.request.get("/api/bootstrap")).json()).docs).includes(
        "核对来源后整理结论",
      ),
    )
    .toBe(true);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await verify();
});
