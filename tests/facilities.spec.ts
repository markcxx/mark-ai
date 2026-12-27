import { test, expect, click } from "./helpers";

test("管理后台轮询设置可追加和移除密钥，重载只回显编号", async ({ page: p }) => {
  const slots = p.locator('[data-setting="Tavily"] .pool-slot');
  const save = async () => {
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/api/admin/services") && r.request().method() === "PUT",
    );
    await click(p, "保存设置");
    const result = await response;
    expect(result.ok()).toBe(true);
    expect(await result.text()).not.toContain("tavily-test-");
  };
  await p.goto("/admin/facilities");
  const input = p.getByLabel("Tavily", { exact: true });
  await expect(input).toBeVisible();
  const firecrawl = p.getByLabel("Firecrawl", { exact: true });
  await firecrawl.fill(Array.from({ length: 27 }, (_, i) => "firecrawl-test-" + i).join(","));
  await click(p, "添加 Firecrawl 密钥");
  const fireSlots = p.locator('[data-setting="Firecrawl"] .pool-slot');
  await expect(fireSlots).toHaveCount(0);
  await click(p, "管理 27 把密钥");
  await expect(fireSlots).toHaveCount(27);
  await click(p, "撤销更改");
  await input.fill("tavily-test-1，tavily-test-2");
  await save();
  await expect(slots).toHaveText(["密钥 1", "密钥 2"]);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload();
  await expect(input).toHaveValue("");
  await expect(slots).toHaveCount(2);
  await click(p, "移除 Tavily 密钥 1");
  await input.fill("tavily-test-3");
  await save();
  await expect(slots).toHaveText(["密钥 1", "密钥 2"]);
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
    .toBeLessThanOrEqual(1);
  await click(p, "移除 Tavily 密钥 1");
  await click(p, "移除 Tavily 密钥 2");
  await save();
  await expect(slots).toHaveCount(0);
});

test("设置和后台选中项与主页沿用相同的中性颜色", async ({ page: p }) => {
  for (const theme of ["dark", "light"] as const) {
    await p.emulateMedia({ colorScheme: theme });
    for (const path of ["/settings/personal", "/admin/providers"]) {
      await p.goto(path);
      const active = p.locator(".studio-directory .directory-item[aria-current]").first();
      await expect(active).toBeVisible();
      await expect
        .poll(() =>
          active.evaluate((el) => {
            const sample = document.createElement("span");
            sample.style.cssText = "background:var(--active);color:var(--text)";
            el.append(sample);
            const ok = (["color", "backgroundColor"] as const).every(
              (k) => getComputedStyle(sample)[k] === getComputedStyle(el)[k],
            );
            sample.remove();
            return ok;
          }),
        )
        .toBe(true);
    }
  }
});
