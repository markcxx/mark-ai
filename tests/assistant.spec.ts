import { test, button, ask, expect, click } from "./helpers";

test("助理使用自己的角色指令、模型和个人技能，切回首页不改变默认配置", async ({ page: p }) => {
  const result = await p.request.put("/api/documents", {
    headers: { "x-markai": "workspace" },
    data: {
      id: "skills",
      revision: 0,
      data: {
        items: [
          {
            id: "plan",
            command: "plan",
            name: "策划模板",
            description: "明确先后关系",
            prompt: "根据截止日期倒排。",
          },
        ],
      },
    },
  });
  expect(result.ok()).toBe(true);
  await p.goto("/");
  await click(p, "添加助理");
  const dialog = p.getByRole("dialog", { name: "添加助理" });
  const field = dialog.getByRole("textbox", { name: "助理名称" });
  await field.fill("克洛蒂");
  await expect(dialog.getByRole("alert")).toHaveText("已有同名助理，请换个名字");
  await expect(button(p, "保存")).toBeDisabled();
  await field.fill("活动搭档");
  await click(p, "更换助理头像");
  await click(p, "企鹅");
  await dialog.getByRole("textbox", { name: "角色指令" }).fill("只安排两周以内的活动。");
  await click(p, "助理模型");
  await p.getByLabel("筛选助理模型").fill("openai/备用模型");
  await p.getByLabel("筛选助理模型").press("Enter");
  await expect(button(p, "助理模型")).toContainText("备用模型");
  await click(p, "策划模板");
  await click(p, "保存");
  await expect(dialog).toHaveCount(0);
  await p.reload();
  await click(p, "与活动搭档新对话");
  await expect(button(p, "移除技能 策划模板")).toBeVisible();
  await expect(p).toHaveURL(/\/agent\//);
  const chat = async (text: string) => {
    const request = p.waitForRequest((r) => r.url().endsWith("/api/chat"));
    await ask(p, text);
    return (await request).postDataJSON();
  };
  const own = await chat("准备工作");
  expect(own.system).toContain("根据截止日期倒排。");
  expect(own.system).toContain("只安排两周以内的活动。");
  expect(own.model).toBe("openai/备用模型");
  await click(p, "返回首页");
  const basic = await chat("不需要活动");
  expect(basic.system).not.toContain("根据截止日期倒排。");
  expect(basic.system).not.toContain("只安排两周以内的活动。");
  expect(basic.model).toBe("deepseek/deepseek-v4.1-flash");
  const invite = await chat("@活动搭档 继续");
  expect(invite.model).toBe("openai/备用模型");
  expect(invite.system).toContain("根据截止日期倒排。");
  expect(invite.prompt).toBe("继续");
  await expect(p).toHaveURL(/\/c\//);
  const after = await chat("普通对话");
  expect(after.model).toBe(basic.model);
  expect(after.system).not.toContain("只安排两周以内的活动。");
});
