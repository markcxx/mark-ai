import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const baseURL = process.env.MARKAI_E2E_URL;
const channel =
  process.env.PW_CHANNEL ?? (existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined);
export default defineConfig({
  testDir: "tests",
  timeout: 30000,
  expect: { timeout: 6000 },
  workers: 3,
  reporter: "list",
  fullyParallel: true,
  use: {
    baseURL,
    channel,
    actionTimeout: 6500,
    navigationTimeout: 16000,
    locale: "zh-CN",
    viewport: { width: 1366, height: 860 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
