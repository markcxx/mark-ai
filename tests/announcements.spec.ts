import { randomUUID } from "node:crypto";
import { test, click, button, expect } from "./helpers";

test("区分收件箱和公开公告，发布、关闭、修订、撤下及登录入口", async ({
  page: p,
  browser,
  baseURL,
}) => {
  const guest = await browser.newPage({
    baseURL,
    viewport: { width: 320, height: 690 },
    hasTouch: true,
    isMobile: true,
  });
  const id = randomUUID(),
    headers = { "x-markai": "workspace" };
  const post = {
    id,
    channel: "inbox",
    destination: "none",
    published: true,
    title: "成员通知",
    body: "仅向已登录的成员显示",
  };
  const publicPosts = async () => (await (await guest.request.get("/api/bootstrap")).json()).posts;
  try {
    const publish = (data: object) =>
      p.request.put("/api/admin/announcements", { headers, data: { ...post, ...data } });
    expect((await publish({})).ok()).toBe(true);
    expect(
      (
        await publish({
          channel: "home",
          destination: "custom",
          action: "错误",
          url: "javascript:void(0)",
        })
      ).status(),
    ).toBe(400);
    await p.goto("/admin/announcement");
    const pick = async (name: string, value: string) => {
      await p.getByRole("combobox", { name }).click();
      await p.getByRole("option", { name: value, exact: true }).click();
    };
    await pick("展示位置", "工作台首页");
    await p.getByPlaceholder("用一句话概括公告内容").fill("模型更新");
    await p.getByPlaceholder(/输入具体的更新/).fill("可通过模型库查看本次更新");
    await pick("公告跳转页面", "模型库");
    await click(p, "保存草稿");
    await expect(button(p, "编辑公告 模型更新")).toBeVisible();
    expect(await publicPosts()).toEqual([]);
    await click(p, "编辑公告 模型更新");
    await click(p, "发布公告");
    await expect(button(p, "撤下公告 模型更新")).toBeVisible();
    await guest.goto("/");
    await button(guest, "模型更新").tap();
    await expect(guest.locator(".notice-details")).toContainText("可通过模型库");
    await expect(guest.locator(".notice-details a")).toHaveAttribute("href", "/models");
    await guest.keyboard.press("Escape");
    await click(guest, "关闭公告");
    await guest.reload();
    await expect(guest.locator(".welcome")).toBeVisible();
    await expect(guest.locator(".site-notice")).toHaveCount(0);
    await click(p, "编辑公告 模型更新");
    await p.getByPlaceholder("用一句话概括公告内容").fill("模型更新说明");
    await click(p, "更新公告");
    await expect(button(p, "撤下公告 模型更新说明")).toBeVisible();
    await guest.reload();
    await expect(button(guest, "模型更新说明")).toBeInViewport();
    await click(p, "撤下公告 模型更新说明");
    await p.getByRole("dialog").getByRole("button", { name: "撤下公告" }).click();
    await expect(button(p, "撤下公告 模型更新说明")).toHaveCount(0);
    expect(await publicPosts()).toEqual([]);
    const first = { id: randomUUID(), channel: "login", title: "欢迎回来，旧版账号可以直接登录" };
    await publish(first);
    await publish({ ...first, id: randomUUID(), title: "登录须知", closable: false });
    expect(await publicPosts()).toHaveLength(1);
    await guest.goto("/login");
    await expect(button(guest, "登录须知")).toBeVisible();
    await expect(button(guest, "关闭公告")).toHaveCount(0);
    await button(guest, "登录须知").tap();
    await expect(guest.locator(".notice-details")).toContainText(post.body);
    expect(await guest.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    for (const item of await publicPosts())
      await p.request.delete("/api/admin/announcements/" + item.id, { headers });
    await guest.close();
  }
});
