import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { fixtureSite } from "../../tests/fixture-site";
import { settings, events } from "./schema";
import { config, saveConfig, editConfig, revision, initializeDatabase, audit } from "../db";
import { migrate } from "./postgres";
import { randomUUID } from "node:crypto";

let fixture: Awaited<ReturnType<typeof fixtureSite>>;
beforeAll(async () => {
  fixture = await fixtureSite();
}, 30000);
afterAll(async () => {
  await fixture?.close();
});
describe("workbench in the original PostgreSQL database", () => {
  it("persists encrypted configuration across boot and reapplying migrations", async () => {
    const key = randomUUID();
    await saveConfig("test-model", { key });
    const [row] = await fixture.pg.select().from(settings);
    expect(row.payload.includes(key)).toBe(false);
    await migrate(fixture.pg);
    await initializeDatabase(fixture.pg, fixture.site.secret);
    expect(config("test-model", {})).toEqual({ key });
  });
  it("rolls back a failed settings change together with its audit row", async () => {
    await fixture.provision("测试管理", true, "test-admin");
    await expect(
      editConfig(async (set, tx) => {
        set("batch", "bad");
        await audit("test-admin", "更改配置", "test", tx);
        throw Error("aborted");
      }),
    ).rejects.toThrow("aborted");
    expect(revision("batch")).toBe(0);
    expect(await fixture.pg.select().from(events)).toHaveLength(0);
  });
  it("serializes concurrent edits, never returns a mutable configuration reference", async () => {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        editConfig((set) => {
          const data = config("checks", { n: 0 });
          set("checks", { n: data.n + 1 });
        }),
      ),
    );
    const saved = config("checks", { n: 0 });
    expect(saved.n).toBe(5);
    saved.n = 10;
    expect(config("checks", { n: 0 }).n).toBe(5);
    expect(revision("checks")).toBe(5);
  });
  it("does not silently re-initialize a database when the secret is wrong", async () => {
    await saveConfig("protected", 123);
    await expect(initializeDatabase(fixture.pg, randomUUID())).rejects.toThrow();
    await initializeDatabase(fixture.pg, fixture.site.secret);
    expect(config("protected", 0)).toBe(123);
  });
});
