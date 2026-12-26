import { expect, it } from "vitest";
import { shouldUseDevelopmentProxy } from "./service-fetch";
it("只在开发环境为服务地址应用已有网络代理", () => {
  const env = { NODE_ENV: "development", HTTPS_PROXY: "http://127.0.0.1:8000" };
  expect(shouldUseDevelopmentProxy("https://example.test", env)).toBe(true);
  expect(shouldUseDevelopmentProxy("http://127.0.0.1:11434", env)).toBe(false);
  expect(
    shouldUseDevelopmentProxy("https://example.test", { ...env, NODE_ENV: "production" }),
  ).toBe(false);
  expect(
    shouldUseDevelopmentProxy("https://example.test", { ...env, MARKAI_DISABLE_ENV_PROXY: "true" }),
  ).toBe(false);
});
