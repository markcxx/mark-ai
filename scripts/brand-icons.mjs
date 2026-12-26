// Export the product SVG for platforms which still request ICO or a home-screen PNG.
// Run only after changing the SVG. No browser or system tools are needed in production.
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

const source = await readFile("public/images/markai-fold.svg", "base64");
const channel =
  process.env.PW_CHANNEL ?? (existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined);
const browser = await chromium.launch({ channel });
try {
  const page = await browser.newPage();
  await page.setContent(
    '<style>body{margin:0;display:grid;place-items:center;height:100vh}</style><img src="data:image/svg+xml;base64,' +
      source +
      '" alt="MarkAI">',
  );
  await page.locator("img").evaluate((img) => img.decode());

  async function render(size, inset = 0) {
    await page.setViewportSize({ width: size, height: size });
    await page.locator("img").evaluate(
      (img, pixels) => {
        img.width = img.height = pixels;
      },
      size - inset * 2,
    );
    return page.screenshot({ type: "png", omitBackground: inset === 0 });
  }

  await writeFile("public/apple-touch-icon.png", await render(180, 19));
  // ICO stores a six-byte header, then a 16-byte directory entry per PNG.
  const sizes = [16, 32, 48, 64];
  const directory = Buffer.alloc(6 + 16 * sizes.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  const images = [];
  let offset = directory.length;
  for (const [index, size] of sizes.entries()) {
    const data = await render(size);
    const entry = 6 + index * 16;
    directory[entry] = directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(data.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    images.push(data);
    offset += data.length;
  }
  await writeFile("public/favicon.ico", Buffer.concat([directory, ...images]));
} finally {
  await browser.close();
}
