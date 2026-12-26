import { test, ask, expect, button, click } from "./helpers";

// A small silent PCM fixture keeps browser playback deterministic without contacting a speech service.
function silence(seconds: number) {
  const size = Math.floor(8000 * seconds) * 2;
  const bytes = Buffer.alloc(44 + size);
  bytes.write("RIFF");
  bytes.writeUInt32LE(36 + size, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24);
  bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(size, 40);
  return bytes;
}
test("暂停、调速、下载和重播不重复请求语音", async ({ page: p }) => {
  let count = 0;
  await p.route("**/api/speech", async (route) => {
    count++;
    await route.fulfill({ contentType: "audio/wav", body: silence(5) });
  });
  await p.goto("/");
  await ask(p, "早上好");
  await p.locator(".answer-body").hover();
  await click(p, "朗读");
  await click(p, "暂停朗读");
  const range = p.getByRole("slider", { name: "本段播放进度" });
  await expect(range).toHaveAttribute("max", "5");
  await click(p, "朗读选项");
  await p.getByRole("menuitem", { name: "1.5×" }).click();
  await click(p, "朗读选项");
  const file = p.waitForEvent("download");
  await p.getByRole("menuitem", { name: "下载音频" }).click();
  expect((await file).suggestedFilename()).toMatch(/\.wav$/);
  await p.setViewportSize({ width: 320, height: 720 });
  const player = p.locator(".narration-bar");
  expect(await player.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await range.press("End");
  await range.press("ArrowLeft");
  if (await button(p, "继续朗读").isVisible()) await click(p, "继续朗读");
  await click(p, "重新播放");
  await expect(button(p, "暂停朗读")).toBeVisible();
  await click(p, "关闭语音播放器");
  expect(count).toBe(1);
  await expect(player).toHaveCount(0);
});
test("等待合成时支持取消和切换会话", async ({ page: p }) => {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await p.route("**/api/speech", async (r) => {
    await pending;
    await r.fulfill({ contentType: "audio/wav", body: silence(1) });
  });
  await p.goto("/");
  await ask(p, "早上好");
  await p.locator(".answer-body").hover();
  await click(p, "朗读");
  await expect(button(p, "正在生成语音")).toBeDisabled();
  await click(p, "新对话");
  release();
  await expect(p.locator(".narration-bar")).toHaveCount(0);
});
