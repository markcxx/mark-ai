import { member as addMember } from "./helpers";
import { test, expect, click, menu } from "./helpers";

const headers = { "x-markai": "workspace" };
test("后台管理成员的登录设备和工作台资源，移除前可取消", async ({ page: p, browser, baseURL }) => {
  const { email, password } = await addMember(p, "演示成员");
  const member = await browser.newPage({ baseURL });
  try {
    const login = await member.request.post("/api/auth/login", {
      headers,
      data: { email, password },
    });
    expect(login.status()).toBe(200);
    const file = await member.request.post("/api/artifacts", {
      headers,
      data: { name: "一份试用稿.md", kind: "markdown", content: "# 仅自己可见" },
    });
    expect(file.ok()).toBe(true);
    await p.goto("/admin/members");
    await click(p, "演示成员的管理选项");
    await menu(p, "设备与数据");
    const dialog = p.getByRole("dialog");
    await expect(dialog).toContainText("共 1 项");
    await dialog.getByRole("button", { name: "文件", exact: true }).click();
    await expect(dialog).toContainText("一份试用稿.md");
    await expect(dialog).not.toContainText("仅自己可见");
    await dialog.getByLabel("选择本页").check();
    await click(p, /^永久删除/);
    await click(p, "取消");
    await expect(dialog).toContainText("一份试用稿.md");
    await p.setViewportSize({ width: 390, height: 760 });
    await click(p, /^永久删除/);
    await expect(dialog.getByRole("alert")).toBeInViewport();
    await click(p, "确认永久删除");
    await expect(dialog).toContainText("暂无文件");
    expect(await (await member.request.get("/api/files")).json()).toHaveLength(0);
    await click(p, "登录设备");
    await dialog.getByLabel("选择本页").check();
    await click(p, /^退出设备/);
    await click(p, "确认退出设备");
    await expect(dialog).toContainText("暂无登录设备");
    expect((await member.request.get("/api/files")).status()).toBe(401);
  } finally {
    await member.close();
  }
});
