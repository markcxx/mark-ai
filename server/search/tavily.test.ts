import { expect, it, vi } from "vitest";
vi.mock("../catalog", () => ({ facilities: () => ({ search: { tavily: "", firecrawl: "" } }) }));
import { buildSearchBody } from "./tavily";
it("将语言和地区偏好用于检索，跟随提问不覆盖检索语言", () => {
  const expected = buildSearchBody("开源社区", { region: "中国大陆", locale: "简体中文" });
  expect(expected).toMatchObject({ language: "zh-cn", country: "china", query: "开源社区" });
  const hk = buildSearchBody("展览", { region: "中国香港", locale: "繁體中文" });
  expect(hk).toMatchObject({ language: "zh-tw", query: "展览 香港" });
  expect(hk).not.toHaveProperty("country");
  const automatic = buildSearchBody("open source", { locale: "auto", region: "auto" });
  expect(automatic).not.toHaveProperty("country");
  expect(automatic).not.toHaveProperty("language");
});
