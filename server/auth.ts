import type { Directory } from "./identity/directory";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { ensure } from "./errors";
import { refreshConfig } from "./db";
import type { Actor } from "../shared/account";
export type { Actor };
declare module "fastify" {
  interface FastifyRequest {
    actor: Actor | null;
    deviceId: string;
  }
}
export const isAdmin = (actor: Actor | null) => actor?.role === "owner" || actor?.role === "admin";
export function actor(req: FastifyRequest) {
  ensure(req.actor, "请先登录", 401);
  return req.actor;
}
export function admin(req: FastifyRequest) {
  const user = actor(req);
  ensure(isAdmin(user), "需要管理员权限", 403);
  return user;
}
export function registerAuth(app: FastifyInstance, directory: Directory) {
  app.decorateRequest("actor", null);
  app.decorateRequest("deviceId", "");
  app.addHook("onRequest", async (req, reply) => {
    if (!req.url.startsWith("/api/")) return;
    reply.header("Cache-Control", "private, no-store").header("X-Content-Type-Options", "nosniff");
    const { origin, host } = req.headers;
    ensure(
      !origin || (URL.canParse(origin) && new URL(origin).host === host),
      "请从本站访问接口",
      403,
    );
    const callback =
      req.method === "GET" && /^\/api\/auth\/(?:callback|reset-password)\//.test(req.url);
    ensure(
      callback || !["cross-site", "same-site"].includes(req.headers["sec-fetch-site"] ?? ""),
      "请从本站打开",
      403,
    );
    if (!["GET", "HEAD"].includes(req.method))
      ensure(req.headers["x-markai"] === "workspace", "请刷新页面再试", 403);
    if (callback) return;
    await refreshConfig();
    if (req.url !== "/api/auth/logout" && !req.url.startsWith("/api/public/"))
      await directory.identify(req, reply);
    // Multiple tabs can share a browser login while still showing different
    // workspaces. An old tab must never submit its drafts to the new account.
    const expected = req.headers["x-markai-account"];
    if (
      expected &&
      req.actor &&
      !["/api/auth/login", "/api/auth/social", "/api/auth/register"].includes(req.url)
    )
      ensure(
        expected === encodeURIComponent(req.actor.id),
        "登录账号已切换，请复制未保存的内容后刷新页面。",
        412,
      );
    if (req.url.startsWith("/api/admin/")) admin(req);
  });
}
