import { expect, test, button, click, menu, input, ask } from "./helpers";
import type { Page } from "@playwright/test";

async function selectText(p: Page) {
  const answer = p.locator(".answer-body p").first();
  await answer.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await expect(p.getByRole("group", { name: "所选文字操作" })).toBeInViewport();
}
test("编辑回复，预览并保存为独立版本，切回原文", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "早上好");
  await click(p, "回复操作");
  await menu(p, "编辑回复");
  const editor = p.getByLabel("编辑回复内容");
  await editor.fill("**校对**后的说明。");
  await click(p, "预览");
  await expect(p.locator(".edit-reply strong")).toHaveText("校对");
  await click(p, "保存为新版本");
  await expect(p.locator(".assistant-heading")).toContainText("已编辑");
  await expect(p.locator(".answer-body")).toHaveText("校对后的说明。");
  await expect
    .poll(async () =>
      JSON.stringify((await (await p.request.get("/api/bootstrap")).json()).docs).includes("校对"),
    )
    .toBe(true);
  await p.reload();
  await expect(p.locator(".answer-body")).toContainText("校对");
  await click(p, "上一版");
  await expect(p.locator(".answer-body")).toContainText("早上好");
  await click(p, "回复操作");
  await menu(p, "收起回复");
  await expect(p.locator(".answer-body")).toHaveCount(0);
  await click(p, "展开回复");
  await expect(p.locator(".answer-body")).toBeVisible();
  await p.locator(".bubble").hover();
  await click(p, "问题操作");
  await menu(p, "收起问题");
  await click(p, "展开问题");
  await expect(p.locator(".bubble")).toHaveText("早上好");
});
test("划词引用和就地追问保留主输入框草稿，分享只包含指定问答", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "不包含的提问");
  await input(p).fill("主输入框草稿");
  await selectText(p);
  await click(p, "引用追问");
  await expect(p.locator(".excerpt-list.in-draft")).toContainText("早上好");
  await expect(input(p)).toHaveValue("主输入框草稿");
  await click(p, "取消引用");
  await selectText(p);
  await click(p, "就地追问");
  await p.getByLabel("划词追问内容").fill("解释这段话");
  const req = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await click(p, "发送追问");
  const content = (await req).postDataJSON();
  expect(content.prompt).toContain("> 早上好");
  expect(content.prompt).toContain("解释这段话");
  await expect(p.locator(".answer-body").nth(1)).toContainText("早上好");
  await expect(input(p)).toHaveValue("主输入框草稿");
  await p.locator(".answer-body").last().hover();
  await button(p, "回复操作").last().click();
  await menu(p, "分享这组问答");
  await expect(p.locator(".snapshot")).not.toContainText("不包含的提问");
  await expect(p.locator(".snapshot h1")).toHaveText("解释这段话");
  await p.keyboard.press("Escape");
  const follow = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await ask(p, "可以再详细一些吗？");
  const context = (await follow).postDataJSON().history;
  expect(context.at(-2).text).toContain("> 早上好");
  expect(context.at(-2).text).toContain("解释这段话");
});
test("长对话索引按屏幕位置导航，问答可连续多选并适配窄屏", async ({ page: p }) => {
  await p.goto("/");
  const prompts = [
    "给我几个晨读主题",
    "从天文学开始",
    "从行星运动到星系演化",
    "写一段适合分享的摘要",
    "改成三个段落",
    "再加一个具体例子",
  ];
  for (const text of prompts) await ask(p, text);
  await p.reload();
  await expect(p.locator(".bubble").last()).toBeInViewport();
  const rail = button(p, /^提问索引/);
  await expect(rail).toHaveAccessibleName(/第 6 条/);
  await rail.hover();
  const list = p.locator(".question-jumps");
  await expect(list).toBeVisible();
  await list.getByText("给我几个晨读主题").click();
  await expect(p.locator(".bubble").first()).toBeInViewport();
  await expect(rail).toHaveAccessibleName(/第 1 条/);
  await rail.focus();
  await rail.press("Enter");
  await expect(list.locator("button").first()).toBeFocused();
  await p.keyboard.press("End");
  await p.keyboard.press("Enter");
  await expect(p.locator(".bubble").last()).toBeInViewport();
  await p.locator(".answer-body").last().hover();
  await button(p, "回复操作").last().click();
  await menu(p, "选择问答");
  await button(p, "选择 " + prompts[3]).click({ modifiers: ["Shift"] });
  await expect(p.locator(".turn.checked")).toHaveCount(3);
  await p.setViewportSize({ width: 390, height: 844 });
  await expect(rail).toHaveCount(0);
  await click(p, "选择到这里 · " + prompts[0]);
  await expect(p.locator(".turn.checked")).toHaveCount(6);
  await click(p, "退出选择");
  await expect(p.locator(".selection-bar")).toHaveCount(0);
});
test("回复菜单支持按模型 ID 切换版本，菜单关闭后保留原版本", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "模型对比");
  await click(p, "回复操作");
  await p.getByRole("menuitem", { name: "换个模型回答" }).hover();
  const search = p.getByRole("searchbox", { name: "搜索回答模型" });
  await search.fill("openai/备用模型");
  await expect(p.locator(".retry-models [role=menuitem]")).toHaveCount(1);
  const request = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
  await search.press("Enter");
  expect((await request).postDataJSON().model).toBe("openai/备用模型");
  await expect(p.locator(".variant")).toContainText("2 / 2");
  await expect(p.locator(".retry-models")).toHaveCount(0);
  await click(p, "上一版");
  await expect(p.locator(".assistant-heading")).toContainText("DeepSeek V4.1 Flash");
});
