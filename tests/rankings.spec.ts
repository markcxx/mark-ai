import { test, expect, click, button, ask, menu } from "./helpers";

test("公开评测支持分页、切换指标、筛选、雷达对比及散点分布", async ({ page: p }) => {
  await p.goto("/rankings");
  const chart = p.locator(".evaluation-chart");
  await expect(chart).toHaveAttribute("alt", /综合智能 · Variant 0/);
  await expect
    .poll(() => chart.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await click(p, "下一页");
  await expect(chart).toHaveAttribute("alt", /综合智能 · Variant 10/);
  // Reverting a partly typed filter must not reset the current page later.
  const query = p.getByRole("textbox", { name: "筛选评测模型" });
  await p.clock.install();
  await query.fill("Vari");
  await query.clear();
  await p.clock.runFor(300);
  await expect(chart).toHaveAttribute("alt", /综合智能 · Variant 10/);
  await query.fill("Variant 3");
  await p.clock.runFor(300);
  await expect(chart).toHaveAttribute("alt", /综合智能 · Variant 3$/);
  await query.clear();
  await p.clock.runFor(300);
  await expect(chart).toHaveAttribute("alt", /综合智能 · Variant 0/);
  await p.getByRole("combobox", { name: "评测指标" }).click();
  await p.getByRole("option", { name: "输出速度" }).click();
  await expect(chart).toHaveAttribute("alt", /输出速度 · Variant 12/);
  await p.getByRole("combobox", { name: "开发者" }).click();
  await p.getByRole("option", { name: "East" }).click();
  await expect(chart).toHaveAttribute("alt", /输出速度 · Variant 11/);
  await click(p, "对比 Variant 11");
  await expect(chart).toHaveAttribute("alt", /Variant 11.*共同指标/);
  await expect(button(p, "对比模型 1")).toContainText("Variant 11");
  await click(p, "分布");
  await expect(chart).toHaveAttribute("alt", /综合智能领先/);
  await click(p, "模型库");
  await expect(p).toHaveURL(/\/models$/);
  await p.goBack();
  await expect(chart).toBeVisible();
});
test("我的实测只使用自己的完整对话，切回选中模型不丢草稿", async ({ page: p }) => {
  await p.goto("/");
  await ask(p, "早上好");
  await p.getByLabel("消息输入框").fill("切回聊天");
  await click(p, "更多导航");
  await menu(p, "模型排名");
  await click(p, "我的实测");
  await expect(p.locator(".personal-measure")).toContainText("测试模型");
  await click(p, "使用");
  await expect(p).toHaveURL(/\/c\//);
  await expect(p.getByLabel("消息输入框")).toHaveValue("切回聊天");
  await expect(button(p, /^选择模型/)).not.toHaveAccessibleName(/Auto/);
  await click(p, /^选择模型/);
  await click(p, /Auto · 自动选择/);
  await expect(button(p, /^选择模型/)).toHaveAccessibleName(/Auto/);
});
