import type { Page } from "@playwright/test";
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
  await expect(p.locator(".personal-measure")).toContainText("DeepSeek V4.1 Flash");
  await click(p, "使用");
  await expect(p).toHaveURL(/\/c\//);
  await expect(p.getByLabel("消息输入框")).toHaveValue("切回聊天");
  await expect(button(p, /^选择模型/)).not.toHaveAccessibleName(/Auto/);
  await click(p, /^选择模型/);
  await click(p, /^Auto .*Flash/);
  await expect(button(p, /^选择模型/)).toHaveAccessibleName(/Auto/);
});

test("榜单复用工作台侧栏和手机抽屉，各分区及图表仅在内部滚动", async ({ page: p }) => {
  await p.goto("/rankings");
  const main = p.locator(".work-panel .rankings-frame");
  await expect(main).toBeVisible();
  await expect(p.locator(".sidebar .assistant-group")).toBeVisible();
  await expect(p.locator(".workspace aside")).toHaveCount(1);
  await click(p, "收起侧边栏");
  await expect(button(p, "展开侧边栏")).toBeVisible();
  await click(p, "展开侧边栏");
  await click(p, "Top 20");
  await expect(main.locator(".rank-paging")).toContainText("1–13 / 13");
  await click(p, "条形图");
  await expect(main.locator(".rank-list .evaluation-chart")).toBeVisible();
  await click(p, "柱状图");
  await click(p, "数据来源与评测口径");
  await expect(p.locator(".ranking-reference")).toContainText("同分并列");
  await p.keyboard.press("Escape");
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 745 });
    await click(p, "展开侧边栏");
    await expect(p.locator(".drawer .assistant-group")).toBeVisible();
    await p.keyboard.press("Escape");
    for (const [tab, label] of [
      ["专业能力", "工程"],
      ["速度与价格", "输出速度"],
      ["智能指数", "综合智能"],
      ["概览", "综合智能"],
    ]) {
      await click(p, tab);
      await expect(main.locator(".evaluation-chart")).toHaveAttribute(
        "alt",
        new RegExp("^" + label),
      );
      await expect
        .poll(() => main.locator(".rank-scroll").evaluate((n) => n.scrollWidth - n.clientWidth))
        .toBeLessThanOrEqual(1);
      const merge = p.getByRole("switch", { name: "合并推理档位" });
      await expect(merge).toBeInViewport();
      await expect
        .poll(() =>
          main.locator(".rank-bars .rank-pan").evaluate((n) => n.scrollWidth > n.clientWidth),
        )
        .toBe(true);
    }
  }
  await click(p, "展开侧边栏");
  await p.locator(".drawer .assistant-group .session-open").first().click();
  await expect(p).toHaveURL(/\/agent\//);
  await expect(main).toHaveCount(0);
  await expect(p.getByLabel("消息输入框")).toBeVisible();
});

async function openComparison(p: Page) {
  // Only catalog display names change. Chart alt text comes from the server fixture (Variant 0 ... 12).
  await p.route("**/api/public/rankings", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    const names = [
      ["Claude Opus 5.6 (Max, Default Fallback)", "Anthropic"],
      ["GPT-6.3 Astra (Max)", "OpenAI"],
      ["Gemini 4 Neon (High)", "Google"],
      ["Claude Opus 5.6 (Medium, Default Fallback)", "Anthropic"],
      ["DeepSeek V4.1 Flash", "DeepSeek"],
    ];
    names.forEach(([name, vendor], i) => Object.assign(json.models[i], { name, vendor }));
    await route.fulfill({ response, json });
  });
  await p.goto("/rankings");
  await click(p, "对比");
}

test("雷达图按品牌展示型号，可选择推理档位、搜索中文别名、直接移除", async ({ page: p }) => {
  await openComparison(p);
  for (const logo of ["claude", "openai", "gemini-color"])
    await expect(p.locator('.radar-trigger [data-brand="' + logo + '"]')).toHaveCount(1);
  await click(p, "对比模型 1");
  const options = p.getByRole("option");
  await expect(options.filter({ hasText: "Claude Opus" })).toHaveCount(1);
  await options.filter({ hasText: "Claude Opus" }).click();
  await expect(p.locator(".radar-family [data-brand=claude]")).toBeVisible();
  await options.filter({ hasText: "Medium" }).click();
  const first = button(p, "对比模型 1");
  await expect(first).toContainText("Medium");
  await expect(first).toBeFocused();
  await expect(p.getByRole("tooltip")).toHaveCount(0);
  await first.locator(".radar-model").hover();
  await expect(p.getByRole("tooltip")).toHaveText(/Claude Opus.*Medium/);
  await click(p, "添加模型");
  const input = p.getByRole("combobox", { name: "搜索添加模型" });
  await input.fill("深度求索");
  await expect(options).toHaveCount(1);
  await input.press("Enter");
  await expect(p.locator(".radar-trigger [data-brand=deepseek]")).toHaveCount(1);
  await expect(p.locator(".evaluation-chart")).toHaveAttribute("alt", /Variant 4/);
  await click(p, /移除 DeepSeek/);
  await expect(button(p, "添加模型")).toBeVisible();
  await expect(p.locator(".evaluation-chart")).not.toHaveAttribute("alt", /Variant 4/);
});

test.describe("触屏对比选单", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 780 } });
  test("选择档位不主动唤起键盘，重开时能看到之前选中的型号", async ({ page: p }) => {
    await openComparison(p);
    const first = button(p, "对比模型 1");
    const input = p.getByRole("combobox", { name: "搜索对比模型 1" });
    const options = p.getByRole("option");
    await first.tap();
    await options.filter({ hasText: "Claude Opus" }).tap();
    await expect(p.locator(".radar-family")).toBeVisible();
    await expect(input).not.toBeFocused();
    await button(p, "返回型号").tap();
    await expect(p.locator(".radar-family")).toHaveCount(0);
    await expect(input).not.toBeFocused();
    await options.filter({ hasText: "Variant 12" }).tap();
    await expect(first).toBeFocused();
    await expect(first).toHaveAccessibleDescription("Variant 12");
    await expect(p.getByRole("tooltip")).toHaveCount(0);
    await first.tap();
    const selected = p.getByRole("option", { selected: true });
    await expect(selected).toBeInViewport({ ratio: 0.95 });
    await expect(selected).toHaveAttribute("data-cursor", "true");
  });
});
