import { test, expect, ask, button, click, menu } from "./helpers";
import type { Page } from "@playwright/test";

async function titleReply(p: Page) {
  let finish!: () => void;
  const release = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await p.route("**/api/assist", async (route) => {
    if (route.request().postDataJSON().type !== "title") return route.continue();
    await release;
    await route.fulfill({ json: { text: "标题：“三日交通攻略”" } });
  });
  return finish;
}

test("自动命名更新标题和侧栏，刷新后从数据库读取", async ({ page: p }) => {
  await p.goto("/");
  const generated = p.waitForResponse(
    async (r) => r.url().endsWith("/api/assist") && r.request().postDataJSON().type === "title",
  );
  await ask(p, "规划杭州三日游");
  expect((await (await generated).json()).model).toBe("openai/测试模型");
  await expect(p.locator(".title-button")).toHaveText("对话标题");
  await expect(p.locator(".recent-group .session-row .session-open").first()).toContainText(
    "对话标题",
  );
  await expect
    .poll(async () =>
      (await (await p.request.get("/api/bootstrap")).json()).docs.some(
        (d: { data: { titleSource: string } }) => d.data.titleSource === "auto",
      ),
    )
    .toBe(true);
  await p.reload();
  await expect(p.locator(".recent-group .session-row .session-open").first()).toContainText(
    "对话标题",
  );
});

test("慢标题只更新原对话，不会把新对话切走", async ({ page: p }) => {
  const release = await titleReply(p);
  await p.goto("/");
  await ask(p, "京都红叶");
  await click(p, "新对话");
  release();
  await expect(p.locator(".recent-group .session-row .session-open").first()).toContainText(
    "三日交通攻略",
  );
  await expect(p.locator(".title-button")).toHaveCount(0);
});
test("手动命名优先于仍在路上的自动标题", async ({ page: p }) => {
  const release = await titleReply(p);
  await p.goto("/");
  await ask(p, "京都的三日路线");
  await click(p, /^对话选项，/);
  await menu(p, "重命名");
  await p.getByLabel("对话名称", { exact: true }).fill("我的旅行笔记");
  await click(p, "保存");
  const done = p.waitForResponse(
    (r) => r.url().endsWith("/api/assist") && r.request().postDataJSON().type === "title",
  );
  release();
  await done;
  await expect(p.locator(".title-button")).toHaveText("我的旅行笔记");
  await expect
    .poll(async () =>
      (await (await p.request.get("/api/bootstrap")).json()).docs.some(
        (d: { data: { title: string } }) => d.data.title === "我的旅行笔记",
      ),
    )
    .toBe(true);
  await p.reload();
  await expect(p.locator(".recent-group .session-row .session-open").first()).toHaveText(
    "我的旅行笔记",
  );
});
test("标题请求超时时保留提问，可重新生成并选择是否保存", async ({ page: p }) => {
  let fail = true;
  await p.route("**/api/assist", async (route) => {
    if (route.request().postDataJSON().type !== "title" || !fail) return route.continue();
    fail = false;
    await route.abort("timedout");
  });
  await p.goto("/");
  await ask(p, "东京周末");
  await expect(p.locator(".title-button")).toHaveText("东京周末");
  await click(p, /^对话选项，/);
  await menu(p, "重命名");
  await click(p, "生成标题");
  await expect(p.getByLabel("对话名称", { exact: true })).toHaveValue("对话标题");
  await click(p, "取消");
  await expect(button(p, "对话选项，东京周末")).toBeVisible();
});
