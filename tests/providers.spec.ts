import { test, expect, click, menu } from "./helpers";
import { upstream } from "./upstream";
import type { Provider } from "../src/data/providers";

test("后台用完整请求地址接入新渠道，可发现、发布及改名，重载后不返回密钥", async ({ page: p }) => {
  const server = await upstream();
  const headers = { "x-markai": "workspace" };
  const catalog = async () => {
    const { channels, revision } = await (await p.request.get("/api/admin/catalog")).json();
    return { providers: channels as Provider[], revision: revision as number };
  };
  const secret = "fixture-only-local-provider";
  try {
    await p.goto("/admin/providers");
    await click(p, "添加提供商");
    const dialog = p.getByRole("dialog");
    await dialog.getByPlaceholder("例如，团队网关").fill("集成验证");
    const url = server.endpoint + "/chat/completions";
    await dialog.getByPlaceholder("https://gateway.example.com/v1").fill(url);
    await dialog.getByPlaceholder("粘贴 API 密钥，留空可稍后配置").fill(secret);
    await dialog.getByRole("button", { name: "添加提供商" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(p.locator(".endpoint-preview-bar")).toHaveText("POST " + url);
    await click(p, "检测连接");
    await expect(p.locator(".connection-pass")).toContainText("ms");
    await click(p, "渠道操作");
    await menu(p, "重命名渠道");
    await p.getByLabel("渠道名称").fill("集成验证 · 修改");
    await p.keyboard.press("Enter");
    await click(p, "密钥轮询 · 1");
    await p.getByLabel("轮询密钥", { exact: true }).fill(secret + "-2," + secret + "-3");
    await click(p, "添加 轮询密钥");
    await expect(p.locator(".pool-slot")).toHaveCount(2);
    await click(p, "高级设置");
    await p.getByRole("combobox", { name: "思考参数" }).click();
    await p.getByRole("option", { name: "enable_thinking" }).click();
    await click(p, "保存配置");
    await expect(p.locator(".provider-identity")).toContainText("集成验证 · 修改");
    await expect(p.getByRole("button", { name: "保存配置" })).toHaveCount(0);
    await click(p, "拉取模型");
    await expect(dialog).toContainText("共发现 2 个");
    await click(p, "全选当前");
    await click(p, "导入并发布 (2)");
    await expect(dialog).toHaveCount(0);
    await click(p, "编辑 Test");
    await dialog.getByPlaceholder("例如，example-chat").fill("acme/v2");
    await dialog.getByPlaceholder("模型选择器中的名称").fill("二代");
    await click(p, "保存更改");
    await expect(dialog).toHaveCount(0);
    await p.reload();
    const data = await catalog();
    const visible = (await (await p.request.get("/api/bootstrap")).json()).catalog;
    expect(JSON.stringify(visible)).not.toContain("集成验证");
    expect(JSON.stringify(visible)).not.toContain(server.endpoint);
    expect(JSON.stringify(visible)).toContain("二代");
    const channel = data.providers.find((v) => v.name === "集成验证 · 修改");
    expect(JSON.stringify(data)).not.toContain(secret);
    expect(channel).toMatchObject({
      backupKeys: ["••••1", "••••2"],
      credential: true,
      enabled: true,
      thinkingParameter: "enable_thinking",
    });
    expect(channel?.models).toHaveLength(2);
    expect(channel?.models.find((m) => m.name === "二代")).toMatchObject({
      remoteId: "acme/v2",
      id: channel!.id + "/acme/v2",
      published: true,
    });
    await p.setViewportSize({ width: 390, height: 775 });
    await click(p, "切换提供商");
    await click(p, /集成验证 · 修改/);
    await expect(p.locator(".provider-identity")).toContainText("集成验证 · 修改");
    await expect(p.getByRole("button", { name: "编辑 二代" })).toBeVisible();
    await click(p, "拉取模型");
    await expect(dialog).toContainText("重合 1 个");
    await expect(dialog).toBeInViewport();
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
  } finally {
    server.close();
    const { providers, revision } = await catalog();
    const provider = providers.find((v) => v.name.startsWith("集成验证"));
    if (provider)
      await p.request.delete("/api/admin/providers/" + provider.id, {
        headers,
        data: { revision },
      });
  }
});
