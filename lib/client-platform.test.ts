import { describe, expect, it } from "vitest";
import { identifyClient } from "./client-platform";

describe("client platform identity", () => {
  it.each([
    "Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X) Firefox/130.0",
  ])("recognizes browser %s as web", (agent) => {
    expect(identifyClient(new Headers({ "user-agent": agent }))).toBe("web");
  });
  it.each(["", "Mozilla/5.0", "curl/8.0"])("keeps unidentifiable agent %s unknown", (agent) => {
    expect(identifyClient(new Headers({ "user-agent": agent }))).toBe("unknown");
  });
});
