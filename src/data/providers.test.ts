import { describe, it, expect } from "vitest";
import { displayModels, type HostedModel } from "./providers";

describe("同名模型的界面标签", () => {
  it("区分日期、Thinking 和不同命名空间，保留后台发布名与 ID", () => {
    const versions = [
      "sonnet",
      "sonnet-thinking",
      "lite-260428",
      "lite-260215",
      "A/test",
      "B/test",
    ];
    const models = versions.map(
      (remoteId, i) =>
        ({
          remoteId,
          name: ["Sonnet", "Lite", "Test"][Math.floor(i / 2)],
          family: "服务",
          id: "channel/" + remoteId,
        }) as HostedModel,
    );
    const shown = displayModels({ name: "服务", models });
    expect(shown.map((m) => m.name)).toEqual([
      "Sonnet",
      "Sonnet · Thinking",
      "Lite · 260428",
      "Lite · 260215",
      "Test · A/test",
      "Test · B/test",
    ]);
    expect(shown.map((m) => m.id)).toEqual(models.map((m) => m.id));
    expect(models[1].name).toBe("Sonnet");
  });
});
