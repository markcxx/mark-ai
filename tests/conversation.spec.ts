import { test, expect, ask, button, input, complete, click, history } from "./helpers";
import type { Page } from "@playwright/test";

const answer = (p: Page) => p.locator(".answer-body").last();
const apiHeaders = { "x-markai": "workspace" };
async function save(p: Page, id: string, data: object) {
  const write = await p.request.put("/api/documents", {
    headers: apiHeaders,
    data: { id, revision: 0, data },
  });
  expect(write.ok()).toBe(true);
}
async function saved(p: Page, contents: string) {
  await expect
    .poll(async () => {
      const { docs } = await (await p.request.get("/api/bootstrap")).json();
      return JSON.stringify(docs).includes(contents);
    })
    .toBe(true);
}
test("完成、存储、刷新、重新生成和版本切换", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "早上好");
  await expect(answer(p)).toHaveText("早上好，今天是新的一天。");
  await expect(p.locator(".conversation")).not.toContainText("<think");
  await saved(p, "新的一天");
  await expect(p).toHaveURL(/\/c\//);
  await p.reload();
  await expect(answer(p)).toContainText("早上好");
  await answer(p).hover();
  await click(p, "重新生成");
  await expect(button(p, "上一版")).toBeVisible();
  await click(p, "上一版");
  await expect(button(p, "下一版")).toBeEnabled();
  await click(p, "下一版");
  await expect(button(p, "下一版")).toBeDisabled();
});
test("停止、继续生成和刷新保留部分结果", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "慢速", false);
  await expect(answer(p)).toContainText("正在生成第一段");
  await click(p, "停止生成");
  await expect(p.locator(".interruption")).toContainText("已停止生成");
  await saved(p, '"stopped"');
  await p.reload();
  await click(p, "继续生成");
  await expect(answer(p)).toContainText("已经续写");
  await expect(p.locator(".interruption")).toHaveCount(0);
  await saved(p, "已经续写");
  await p.reload();
  await expect(answer(p)).toContainText("正在生成第一段");
  await expect(answer(p)).toContainText("已经续写");
});
test("切换会话会取消流，待发内容保留在原会话", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "慢速", false);
  await expect(answer(p)).toContainText("正在生成第一段");
  await input(p).fill("正在排队的消息");
  await click(p, "加入发送队列");
  await click(p, "新对话");
  await expect(input(p)).toBeEmpty();
  await ask(p, "另一条问答");
  await expect(answer(p)).not.toContainText("第一段");
  await saved(p, '"stopped"');
  await history(p, "慢速");
  await expect(p.locator(".interruption")).toContainText("已停止生成");
  await expect(input(p)).toHaveValue("正在排队的消息");
  await expect(p.locator(".response")).toHaveCount(1);
  await expect(answer(p)).not.toContainText("完整结束");
});
test("未能创建会话时恢复输入和附件", async ({ page: p }) => {
  await p.goto("/");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "草稿.txt", mimeType: "text/plain", buffer: Buffer.from("原来的附件") });
  await expect(p.locator(".draft-files")).toContainText("草稿.txt");
  let calls = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/api/chat")) calls++;
  });
  await p.route("**/api/documents", (route) => {
    if (route.request().postDataJSON()?.id?.startsWith("thread:"))
      return route.fulfill({ status: 503, json: { message: "未能保存" } });
    return route.continue();
  });
  await ask(p, "这是还未保存的草稿", false);
  await expect(p.getByText("未能保存", { exact: true })).toBeVisible();
  await expect(input(p)).toHaveValue("这是还未保存的草稿");
  await expect(p.locator(".draft-files")).toContainText("草稿.txt");
  expect(calls).toBe(0);
});
for (const [prompt, label] of [
  ["空正文", "完整正文"],
  ["断流", "提前结束"],
  ["输出上限", "输出长度上限"],
  ["拒绝请求", "模型权限"],
]) {
  test("上游返回 " + prompt + " 时显示可恢复中断", async ({ page: p }) => {
    await p.goto("/");
    await ask(p, prompt);
    await expect(p.locator(".interruption")).toContainText(label);
    await expect(button(p, "重试")).toBeVisible();
    if (prompt === "断流") {
      await expect(answer(p)).toContainText("已经收到的部分");
      await click(p, "继续生成");
      await expect(answer(p)).toContainText("已经收到的部分，已经续写。");
    }
  });
}
for (const action of ["允许一次", "跳过", "停止生成"]) {
  test("使用 / 加载计算器，等待确认后" + action, async ({ page: p }) => {
    await save(p, "generation", { toolBehavior: { calculator: "ask" } });
    await p.goto("/");
    await input(p).fill("/calc");
    await input(p).press("Enter");
    await expect(input(p)).toBeEmpty();
    await ask(p, "12*9", false);
    await expect(p.locator(".tool-approval")).toContainText("12*9");
    await click(p, action);
    await complete(p);
    if (action === "允许一次") {
      await expect(p.locator(".calculation")).toContainText("108");
      await expect(answer(p)).toContainText("计算结果为 108");
    } else {
      await expect(p.locator(".calculation")).toHaveCount(0);
      if (action === "停止生成") {
        await saved(p, "已取消确认");
        await p.reload();
        await expect(p.locator(".tool-approval")).toHaveCount(0);
        await expect(button(p, "继续生成")).toBeEnabled();
      } else await expect(answer(p)).toContainText("已跳过计算");
    }
  });
}
test("通过 @ 指定本次助理，保留原话题所属助理", async ({ page: p }) => {
  await p.goto("/");
  await click(p, "与克洛蒂新对话");
  await input(p).fill("@大肥鱼");
  await p.getByRole("option").filter({ hasText: "大肥鱼" }).click();
  await input(p).press("End");
  await input(p).pressSequentially("12*9");
  await input(p).press("Enter");
  await complete(p);
  await expect(p.locator(".assistant-heading")).toContainText("大肥鱼");
  await expect(answer(p)).toContainText("108");
  await ask(p, "早上好");
  await expect(p.locator(".assistant-heading").last()).toContainText("克洛蒂");
});
for (const [choice, model] of [
  ["system", "备用模型"],
  ["follow", "DeepSeek V4.1 Flash"],
  ["openai/备用模型", "备用模型"],
]) {
  test("翻译、折叠和刷新 " + choice, async ({ page: p }) => {
    await save(p, "preferences", {
      auxiliary: { translate: choice, title: "system", vision: "system", summary: "system" },
    });
    await p.goto("/");
    await ask(p, "早上好");
    await answer(p).hover();
    if (await button(p, "翻译回复").count()) await click(p, "翻译回复");
    else {
      await click(p, "回复操作");
      await p.getByRole("menuitem", { name: "翻译回复" }).hover();
    }
    await p.getByRole("menuitem", { name: "English" }).click();
    const result = p.locator(".translation");
    await expect(result).toContainText(model);
    await expect(result).toContainText("Good morning.");
    await expect(result).not.toContainText("早上好");
    await result.locator("button[aria-expanded]").click();
    await expect(result).not.toContainText("Good morning.");
    await result.locator("button[aria-expanded]").click();
    await saved(p, "Good morning.");
    await p.reload();
    await expect(result).toContainText("Good morning.");
  });
}
test("上下文浮层与本轮实际上送的问答、引用和压缩偏好保持一致", async ({ page: p }) => {
  await save(p, "generation", { limitTurns: true, history: 1, autoCompress: true, compressAt: 70 });
  await p.goto("/");
  await ask(p, "不应带上这条");
  await ask(p, "只携带这条");
  await input(p).fill("下一步");
  await click(p, "查看上下文用量");
  const view = p.locator(".prompt-details");
  await expect(view).toContainText("历史对话 · 1 轮");
  await expect(view).toContainText("70%");
  await p.getByRole("switch", { name: "自动压缩上下文" }).click();
  const turns = p.getByRole("combobox", { name: "携带历史" });
  await turns.click();
  await p.getByRole("option", { name: "全部轮次" }).click();
  await expect(view).toContainText("历史对话 · 2 轮");
  await turns.click();
  await p.getByRole("option", { name: "最近 1 轮", exact: true }).click();
  await p.keyboard.press("Escape");
  const request = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, /^发送消息/);
  const payload = (await request).postDataJSON();
  expect(payload.compress).toBe(false);
  expect(payload.history).toHaveLength(2);
  expect(payload.history[0].text).toBe("只携带这条");
  await complete(p);
  await p.reload();
  await click(p, "查看上下文用量");
  await expect(p.getByRole("switch", { name: "自动压缩上下文" })).not.toBeChecked();
});
test.describe("触摸屏输入选项", () => {
  test.use({ viewport: { width: 320, height: 675 }, hasTouch: true, isMobile: true });
  test("加号菜单可以调整上下文，返回后保留草稿", async ({ page: p }) => {
    await p.goto("/");
    await input(p).fill("待发送的消息");
    await click(p, "添加附件");
    await p.getByRole("menuitem", { name: "上下文用量" }).click();
    const modal = p.getByRole("dialog", { name: "上下文用量" });
    await expect(modal).toContainText("本轮输入与引用");
    await expect(modal).toBeInViewport();
    await modal.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(input(p)).toHaveValue("待发送的消息");
  });
});
