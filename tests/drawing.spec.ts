import { readFile } from "node:fs/promises";
import { test, button, expect, input, click } from "./helpers";

test("图片技能从生成到参考编辑，支持重试、刷新和离线网页下载", async ({ page: p }) => {
  await p.goto("/");
  await input(p).fill("/draw 做一张图");
  await expect(button(p, "移除技能 图片生成")).toBeVisible();
  await click(p, /^发送消息/);
  await expect(p.locator(".image-pending")).toBeVisible();
  const art = p.locator(".image-result");
  await expect(art).toHaveAttribute("data-status", "ready");
  await expect(art).toContainText("180 × 180");
  await expect(button(p, "朗读")).toHaveCount(0);
  await expect(button(p, "翻译回复")).toHaveCount(0);
  // Exercise image conversion without modifying the developer's clipboard.
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async write(items: ClipboardItem[]) {
          const png = await items[0].getType("image/png");
          const image = await createImageBitmap(png);
          document.documentElement.dataset.copiedImage = [image.width, image.height].join("x");
          image.close();
        },
      },
    });
  });
  await click(p, "复制生成图片");
  await expect(p.locator("html")).toHaveAttribute("data-copied-image", "180x180");
  await click(p, "预览生成图片");
  await expect(p.locator(".inspector img").first()).toBeVisible();
  await click(p, "关闭详情");
  const download = p.waitForEvent("download");
  await click(p, "下载生成图片");
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  await input(p).fill("继续修改");
  await click(p, "继续编辑");
  await expect(input(p)).toHaveValue("继续修改");
  await expect(p.locator(".composer .file-row.compact")).toHaveCount(1);
  const request = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, /^发送消息/);
  const body = (await request).postDataJSON();
  expect(body.files).toHaveLength(1);
  expect(body.model).toBe("openai/image/图片测试模型");
  await expect(art).toHaveCount(2);
  await expect(art.last()).toHaveAttribute("data-status", "ready");
  await p.route("**/api/files/*", (r) => r.abort(), { times: 1 });
  await p.reload();
  await expect(art).toHaveCount(2);
  await click(p, /图片未能载入/);
  await expect(art.locator("figcaption")).toHaveCount(2);
  await click(p, "分享对话");
  await expect(p.locator(".snapshot .snapshot-generated")).toHaveCount(0);
  await click(p, "网页");
  await expect(p.locator(".snapshot .snapshot-generated")).toHaveCount(2);
  const html = p.waitForEvent("download");
  await click(p, "保存网页");
  const text = await readFile(await (await html).path(), "utf8");
  expect(text).toContain("data:image/png;base64,");
  expect(text).not.toContain("/api/files/");
});
