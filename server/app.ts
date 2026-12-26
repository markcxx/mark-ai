import { registerWebImages } from "./search/media";
import { registerRankings } from "./rankings/routes";
import Fastify from "fastify";
import cookies from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import { ZodError } from "zod";
import { registerAuth } from "./auth";
import { publicError, RequestError } from "./errors";
import { registerProviders } from "./provider-api";
import { registerChat } from "./ai/chat";
import { registerServices } from "./ai/services";
import { registerFiles } from "./files";
import { filesFor, maxFileSize } from "./storage/files";
import type { CloudArchive } from "./storage/cloud";
import { registerMemberResources } from "./member-resources";
import { registerWorkspace } from "./workspace";

import type { Directory } from "./identity/directory";

export async function createApi(directory: Directory, archive: CloudArchive, proxy = false) {
  const app = Fastify({
    // Only enabled for a loopback-published container behind a single reverse proxy.
    trustProxy: proxy ? (_address: string, hop: number) => hop === 0 : false,
    logger: false,
    bodyLimit: 16 * 1024 * 1024,
    routerOptions: { maxParamLength: 600 },
  });
  app.decorate("archive", archive);
  app.decorate("library", (user: string, admin = false) => filesFor(user, archive, admin));
  await app.register(cookies);
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: () => ({ statusCode: 429, message: "请求过于频繁，请稍后再试" }),
  });
  await app.register(multipart, {
    limits: { files: 1, fileSize: Math.max(maxFileSize, archive.settings.maxFile), parts: 2 },
  });
  app.setErrorHandler((err: unknown, _req, res) => {
    const status = Number((err as { statusCode?: number })?.statusCode);
    const invalid = err instanceof ZodError;
    const code = invalid ? 400 : status >= 400 && status <= 599 ? status : 500;
    const message = invalid
      ? "请检查输入内容" +
        (err.issues[0].path.length ? "（" + err.issues[0].path.join(".") + "）" : "")
      : err instanceof RequestError
        ? err.message
        : code === 413
          ? "内容过大，请尝试拆分后上传"
          : code === 429
            ? "请求过于频繁，请稍后再试"
            : publicError(err);
    return res.code(code).send({ message });
  });
  registerAuth(app, directory);
  (await import("./identity/routes")).registerDirectoryRoutes(app, directory);
  registerFiles(app);
  registerProviders(app);
  registerRankings(app);
  registerWebImages(app);
  registerServices(app);
  registerChat(app);
  registerWorkspace(app, directory);
  registerMemberResources(app, directory);
  return app;
}
