import { randomUUID } from "node:crypto";
import { fixtureSite } from "./fixture-site";
import { cookiesFrom } from "../server/identity/directory";
import { spawn } from "node:child_process";
import { once } from "node:events";
import type { AddressInfo } from "node:net";

import { upstream } from "./upstream";

// No calls to an operator's model endpoints, account database, or chat history.
const fixture = await fixtureSite();
const control = randomUUID();
const local = await upstream();
const { saveConfig } = await import("../server/db");
const { defaults } = await import("../server/catalog");
local.provider.models.push({
  id: "local/mock-image",
  remoteId: "mock-image",
  name: "图片测试模型",
  published: true,
  logo: "openai",
  family: local.provider.name,
  features: ["绘图", "视觉"],
  image: true,
  description: "",
  context: 16,
});
// Two real fixture channels and two dated IDs resolve to a single public model.
const extra = {
  ...local.provider.models[0],
  name: "DeepSeek V4.1 Flash",
  remoteId: "deepseek-v4.1-flash",
  id: "local/deepseek-v4.1-flash",
};
local.provider.models.push(extra);
const mirror = {
  ...local.provider,
  id: "mirror",
  name: "私有中转渠道",
  priority: 2,
  models: [
    {
      ...extra,
      family: "私有中转渠道",
      id: "mirror/deepseek-v4-1-flash-260701",
      remoteId: "deepseek-v4-1-flash-260701",
      name: "DeepSeek V4.1 Flash 260701",
    },
  ],
};
await saveConfig("providers", [local.provider, mirror]);
await saveConfig("evaluations", {
  date: Date.now(),
  version: "test",
  models: Array.from({ length: 13 }, (_, i) => ({
    id: "r" + i,
    name: "Variant " + i,
    vendor: i % 2 ? "East" : "West",
    scores: {
      intelligence: 100 - i,
      speed: 10 + i,
      latency: 0.1 + i / 10,
      engineering: 87 - i,
      legal: 70 + i,
      price: i / 10,
      inputPrice: i / 20,
      outputPrice: i / 4,
    },
  })),
});
await saveConfig("facilities", {
  ...defaults,
  autoModel: "deepseek/deepseek-v4.1-flash",
  translation: "local/other",
  title: "local/test",
});
const args = process.argv.slice(2);
const built = args[0] === "--built";
let server: { close: () => Promise<void> } | undefined;
try {
  let base: string;
  const { createApi } = await import("../server/app");
  const app = await createApi(fixture.directory, fixture.archive);
  // Only this isolated test runner can add accounts to the in-memory directory.
  app.post("/api/test-fixtures", async (req, res) => {
    if (req.headers["x-test-id"] !== control) return res.code(404).send();
    const name = (req.body as { name?: string }).name;
    const credentials = await fixture.provision(name || "Mark Chen", !name);
    if (name) return credentials;
    const { auth, headers } = fixture.directory.client(req);
    const response = await auth.api.signInEmail({ headers, body: credentials, asResponse: true });
    if (!response.ok) throw Error("Test sign-in failed");
    cookiesFrom(response.headers, res);
    return { ok: true };
  });
  app.post("/api/test-fixtures/inbox", async (req, res) => {
    if (req.headers["x-test-id"] !== control) return res.code(404).send();
    return fixture.inbox.get((req.body as { email: string }).email) ?? null;
  });
  app.get("/api/test-avatars/:id", async (req, res) => {
    const { id } = req.params as { id: string };
    return res.type("image/webp").send(await fixture.objects.get("avatars/workbench/" + id, 0));
  });
  if (built) {
    args.shift();
    const { registerStatic } = await import("../server/static");
    server = app;
    await registerStatic(app);
    base = await app.listen({ host: "127.0.0.1", port: 0 });
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      mode: "browser-test",
      plugins: [
        {
          name: "isolated-workbench",
          configureServer(vite) {
            vite.middlewares.use((req, res, next) => {
              if (req.url?.startsWith("/api/")) app.server.emit("request", req, res);
              else next();
            });
          },
        },
      ],
      cacheDir: "node_modules/.vite-browser-test",
      server: { host: "127.0.0.1", port: 5217, strictPort: false },
    });
    await app.ready();
    server = {
      async close() {
        await vite.close();
        await app.close();
      },
    };
    await vite.listen();
    base = "http://127.0.0.1:" + (vite.httpServer!.address() as AddressInfo).port;
  }
  const child = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...args], {
    stdio: "inherit",
    env: { ...process.env, MARKAI_E2E_URL: base, MARKAI_E2E_TOKEN: control },
  });
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 1;
} finally {
  await server?.close();
  await fixture.close();
  local.close();
}
