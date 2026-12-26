import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { tsImport } from "tsx/esm/api";

async function connect(server: ViteDevServer | PreviewServer) {
  if (server.config.mode === "browser-test") return;
  const { createServerApp } = await tsImport(
    "./server/runtime.ts",
    new URL("../", import.meta.url).href,
  );
  const { loadEnv } = await import("vite");
  const env = loadEnv(server.config.mode, server.config.root, "");
  const api = await createServerApp({ ...env, ...process.env });
  await api.ready();
  server.middlewares.use((req, res, next) => {
    if (req.url?.startsWith("/api/")) api.server.emit("request", req, res);
    else next();
  });
  server.httpServer?.once("close", () => {
    void api.close();
  });
}
export function workspaceApi(): Plugin {
  return { name: "workspace-api", configureServer: connect, configurePreviewServer: connect };
}
