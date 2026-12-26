import { expect, test, button, click } from "./helpers";
import type { Page } from "@playwright/test";

async function preferences(p: Page) {
  const data = await (await p.request.get("/api/bootstrap")).json();
  return data.docs.find((doc: { id: string }) => doc.id === "preferences")?.data;
}
test("筛选并预览真实代码和流程图主题，取消不保存，应用后重载", async ({ page: p }) => {
  await p.goto("/settings/rendering");
  const block = p.locator(".code-block").first(),
    diagram = p.locator(".diagram-image img").first();
  await expect(block).toHaveAttribute("data-code-theme", /github-(dark|light)/);
  await expect(diagram).toBeVisible();
  const original = await block.getAttribute("data-code-theme");
  await click(p, "代码高亮主题");
  const options = p.getByRole("option");
  expect(await options.count()).toBeGreaterThan(70);
  await expect(p.locator(".theme-list .theme-sample").first()).toBeVisible();
  await click(p, "深色");
  const search = p.getByRole("combobox", { name: "筛选代码高亮主题" });
  await search.fill("dracula");
  await search.press("ArrowDown");
  await expect(block).toHaveAttribute("data-code-theme", "dracula");
  await search.press("Escape");
  await expect(block).toHaveAttribute("data-code-theme", original!);
  await click(p, "代码高亮主题");
  await search.fill("pierre dark soft");
  await search.press("Enter");
  await expect(block).toHaveAttribute("data-code-theme", "pierre-dark-soft");
  await click(p, "流程图主题");
  expect(await options.count()).toBeGreaterThan(80);
  await p.getByRole("option", { name: "Tokyo Night Storm", exact: true }).click();
  await expect
    .poll(() =>
      diagram.evaluate(
        (el: HTMLImageElement) =>
          el.complete &&
          el.naturalWidth > 0 &&
          decodeURIComponent(el.src).toLowerCase().includes("#24283b"),
      ),
    )
    .toBe(true);
  await click(p, "图表配色");
  await p.getByRole("option", { name: "Caravan", exact: true }).click();
  await expect
    .poll(() => preferences(p))
    .toMatchObject({
      diagramTheme: "tokyo-night-storm",
      codeTheme: "pierre-dark-soft",
      chartPalette: "caravan",
    });
  await p.reload();
  await expect(button(p, "代码高亮主题")).toContainText("Pierre Dark Soft");
  await expect(button(p, "流程图主题")).toContainText("Tokyo Night Storm");
  await expect(button(p, "图表配色")).toContainText("Caravan");
});
test("修改资料、深色外观和搜索设置，定位真实字段后保存", async ({ page: p }) => {
  await p.goto("/settings/personal");
  await p.getByLabel("显示名称").fill("向云");
  await p.getByLabel("所在团队").fill("工作室");
  await p.getByLabel("个人介绍").fill("学习研究");
  await click(p, "保存资料");
  await expect
    .poll(() => preferences(p))
    .toMatchObject({ organization: "工作室", userName: "向云" });
  await p.getByRole("link", { name: "外观" }).click();
  await click(p, "深色");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  const search = p.getByRole("textbox", { name: "搜索设置" });
  await search.fill("小地图");
  await search.press("Enter");
  const jump = p.getByRole("switch", { name: "长对话提问索引" });
  await expect(jump).toBeInViewport();
  await jump.click();
  await expect.poll(() => preferences(p)).toMatchObject({ questionIndex: false, theme: "dark" });
  await p.reload();
  await expect(jump).toHaveAttribute("aria-checked", "false");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  await click(p, "关闭设置");
  await expect(p.locator(".workspace")).toContainText("向云");
});
test.describe("移动端设置", () => {
  test.use({ isMobile: true, hasTouch: true });
  for (const width of [320, 390])
    test(width + "px 设置支持触摸选主题与切换页面", async ({ page: p }) => {
      await p.setViewportSize({ width, height: 736 });
      await p.goto("/settings/rendering");
      await button(p, "代码高亮主题").tap();
      const list = p.getByRole("listbox", { name: "代码高亮主题" });
      await expect(list).toBeInViewport();
      await button(p, "深色").tap();
      await p.getByRole("option", { name: "Ayu Dark", exact: true }).tap();
      await expect(button(p, "代码高亮主题")).toContainText("Ayu Dark");
      await button(p, "展开导航").tap();
      await p.getByRole("link", { name: "外观" }).tap();
      await button(p, "深色").tap();
      await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect
        .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
        .toBeLessThanOrEqual(1);
    });
});
test("上传头像只发送裁剪后的图片，可恢复与刷新", async ({ page: p }) => {
  await p.goto("/settings/personal");
  const field = p.getByLabel("头像图片");
  await field.setInputFiles("public/media/emoji/panda.png");
  await expect(button(p, "保存头像")).toBeEnabled();
  await click(p, "取消");
  await expect(p.locator(".avatar-editor img.avatar")).toHaveCount(0);
  await field.setInputFiles("public/media/emoji/panda.png");
  await expect(button(p, "保存头像")).toBeEnabled();
  await p.getByRole("slider", { name: "缩放头像" }).press("PageUp");
  await click(p, "保存头像");
  await expect(p.getByText("已更新站点头像")).toBeVisible();
  const avatar = p.locator(".avatar-editor img.avatar");
  await p.reload();
  await expect(avatar).toHaveAttribute(
    "src",
    /^https:\/\/avatars\.example\.test\/avatars\/workbench\//,
  );
  expect(await avatar.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(256);
  await click(p, "选择个人头像");
  await click(p, "小熊");
  await expect(avatar).toHaveCount(0);
  await click(p, "恢复头像");
  await expect(avatar).toBeVisible();
});
