import { member } from "./helpers";
import { test, expect, click, input, button } from "./helpers";

test("访客可调整模型和思考模式，登录后沿用已有偏好并取回未发送的草稿", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const { email, password } = await member(owner, "来访者");
  const guest = await browser.newPage({ baseURL });
  const requests: string[] = [];
  guest.on("request", (r) => {
    if (r.url().includes("/api/")) requests.push(new URL(r.url()).pathname);
  });
  const login = async () => {
    await guest.getByLabel("邮箱", { exact: true }).fill(email);
    await guest.getByLabel("密码", { exact: true }).fill(password);
    await click(guest, "登录");
  };
  try {
    await guest.goto("/");
    await input(guest).fill("这段话尚未发送");
    await click(guest, /^选择模型/);
    await click(guest, "备用模型");
    await click(guest, /^思考模式/);
    await click(guest, /^深度思考/);
    await guest.reload();
    await expect(input(guest)).toHaveValue("这段话尚未发送");
    await expect(button(guest, /^选择模型/)).toHaveAccessibleName("选择模型，备用模型，思考模式深度");
    await click(guest, "添加助理");
    await expect(guest.locator(".access-form")).toBeVisible();
    await click(guest, "返回首页");
    await click(guest, /^发送消息/);
    await expect(guest.locator(".access-form")).toBeVisible();
    expect(requests.filter((r) => r !== "/api/bootstrap")).toEqual([]);
    await login();
    await expect(input(guest)).toHaveValue("这段话尚未发送");
    await expect
      .poll(() => guest.evaluate(() => localStorage.getItem("markai:guest-draft")))
      .toBeNull();
    await expect(button(guest, /^选择模型/)).toHaveAccessibleName(/Auto/);
    await guest.reload();
    await expect(input(guest)).toHaveValue("这段话尚未发送");
    expect((await guest.request.get("/api/admin/users")).status()).toBe(403);
    await guest.goto("/admin/providers");
    await expect(input(guest)).toBeVisible();
    await expect(guest).toHaveURL(/\/$/);
  } finally {
    await guest.close();
  }
});
test("登录前保护私人页面，公开目录支持前进后退，不接受外站登录回跳", async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const { email, password } = await member(owner, "临时成员");
  const guest = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 790 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    await guest.goto("/models");
    await expect(guest.locator(".library")).toBeVisible();
    await click(guest, "展开侧边栏");
    await click(guest, "技能中心");
    await expect(guest).toHaveURL(/\/tools$/);
    await guest.goBack();
    await expect(guest).toHaveURL(/\/models$/);
    await guest.goForward();
    await expect(guest).toHaveURL(/\/tools$/);
    for (const path of [
      "/files",
      "/c/id",
      "/agent/gpt",
      "/settings/personal",
      "/login?callbackURL=%2F%2Fexample.test",
    ]) {
      await guest.goto(path);
      await expect(guest.locator(".access-form")).toBeVisible();
    }
    await guest.getByLabel("邮箱", { exact: true }).fill(email);
    await guest.getByLabel("密码", { exact: true }).fill(password);
    await click(guest, "登录");
    await expect(input(guest)).toBeVisible();
    await expect(guest).toHaveURL(baseURL + "/");
  } finally {
    await guest.close();
  }
});
