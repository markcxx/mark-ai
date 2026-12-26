import { randomUUID } from "node:crypto";
import { test, expect, click } from "./helpers";

test("等候名单覆盖注册入口，管理员审核后只允许受邀邮箱完成注册", async ({
  page,
  browser,
  baseURL,
}) => {
  const guest = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const email = randomUUID() + "@example.test";
  const inbox = async () =>
    (
      await page.request.post("/api/test-fixtures/inbox", {
        headers: { "x-markai": "workspace", "x-test-id": process.env.MARKAI_E2E_TOKEN! },
        data: { email },
      })
    ).json();
  try {
    await guest.goto("/register");
    await expect(guest.getByRole("heading", { name: "加入等候名单" })).toBeVisible();
    await expect(guest.getByText("注册并登录")).toHaveCount(0);
    await guest.getByLabel("姓名", { exact: true }).fill("测试用户");
    await guest.getByLabel("邮箱", { exact: true }).fill(email);
    await guest.getByLabel(/申请说明/).fill("在项目中使用 MarkAI");
    await click(guest, "提交申请");
    await expect(guest.getByText("申请已提交")).toBeVisible();
    await page.goto("/admin/members");
    await click(page, "注册设置");
    await click(page, "开放注册");
    await click(page, "保存设置");
    await expect(page.getByText(/确认开放注册？/)).toBeVisible();
    await click(page, "取消");
    await click(page, /注册申请/);
    await page.getByLabel("搜索注册申请").fill(email);
    await expect(page.locator(".application-detail")).toContainText("在项目中使用");
    await click(page, "通过并发送邀请");
    await click(page, "确认发送");
    await expect(page.getByText("已发送邀请邮件")).toBeVisible();
    const invitation = await inbox();
    expect(invitation.kind).toBe("invitation");
    const path = new URL(invitation.url);
    await guest.goto(path.pathname + path.search);
    await expect(guest.getByLabel("邮箱", { exact: true })).toHaveValue(email);
    await expect(guest.getByLabel("邮箱", { exact: true })).not.toBeEditable();
    await expect(guest.getByLabel("姓名")).toHaveValue("测试用户");
    await click(guest, "发送验证码");
    await expect(guest.getByRole("status")).toContainText("验证码已发送");
    const message = await inbox();
    expect(message.kind).toBe("code");
    await guest.getByLabel("验证码", { exact: true }).fill(message.code);
    await guest.getByLabel("密码", { exact: true }).fill(randomUUID());
    await click(guest, "注册并登录");
    await expect(guest.getByLabel("消息输入框")).toBeVisible();
    await click(page, "刷新申请");
    await expect(page.locator(".application-detail")).toContainText("已注册");
  } finally {
    await guest.close();
  }
});
