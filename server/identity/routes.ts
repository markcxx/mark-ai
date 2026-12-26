import { randomInt, randomUUID } from "node:crypto";
import { and, eq, gt, ne, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { actor } from "../auth";
import { ensure } from "../errors";
import { audit } from "../db";
import { type Directory, cookiesFrom } from "./directory";

import { authSessions, verifications, users } from "./schema";
import { registerDirectoryAdmin } from "./admin";
import { canJoin, finishInvitation, registerWaitlist } from "./waitlist";

const email = z.string().trim().email().toLowerCase().max(200);
const pass = z.string().min(8).max(64);
const rate = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
const otpKey = (email: string) => "workbench-registration:" + email;
function sharedUser(req: FastifyRequest) {
  const user = actor(req);
  return user;
}
export function registerDirectoryRoutes(app: FastifyInstance, dir: Directory) {
  const { client, pg, site, mail } = dir;
  registerDirectoryAdmin(app, dir);
  registerWaitlist(app, dir);
  app.post("/api/auth/login", rate, async (req, res) => {
    const { auth, headers } = client(req);
    const body = z.object({ email, password: z.string().min(1).max(128) }).parse(req.body);
    const result = await auth.api.signInEmail({
      headers,
      body: { ...body, callbackURL: "/login?verified=1" },
      asResponse: true,
    });
    if (!result.ok && site.verify && site.email && result.status === 403) {
      const reason = await result.json().catch(() => null);
      ensure(
        reason?.code !== "EMAIL_NOT_VERIFIED",
        "请先使用刚发到邮箱的链接验证账号，再回来登录。",
        403,
      );
    }
    ensure(result.ok, "请检查邮箱和密码，确认账号已验证且未被停用", 401);
    cookiesFrom(result.headers, res);
    return { ok: true };
  });
  app.post(
    "/api/auth/code",
    { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } },
    async (req) => {
      const input = z.object({ email, invitation: z.string().max(300).optional() }).parse(req.body);
      await canJoin(dir, input);
      const identifier = otpKey(input.email);
      const now = Date.now();
      const [existing] = await pg
        .select({ created: verifications.createdAt })
        .from(verifications)
        .where(eq(verifications.identifier, identifier))
        .limit(1);
      ensure(
        !existing?.created || now - existing.created.getTime() > 60000,
        "请等待一分钟再发送验证码",
        429,
      );
      const code = String(randomInt(100000, 1000000));
      const id = randomUUID();
      await pg.delete(verifications).where(eq(verifications.identifier, identifier));
      await pg.insert(verifications).values({
        id,
        identifier,
        value: code,
        createdAt: new Date(),
        expiresAt: new Date(now + 600000),
      });
      try {
        await mail(input.email, { kind: "code", code });
      } catch (e) {
        await pg.delete(verifications).where(eq(verifications.id, id));
        throw e;
      }
      return { ok: true };
    },
  );
  app.post("/api/auth/register", rate, async (req, res) => {
    const input = z
      .object({
        name: z.string().trim().min(1).max(40),
        email,
        password: pass,
        code: z.string().regex(/^\d{6}$/),
        invitation: z.string().max(300).optional(),
      })
      .parse(req.body);
    const result = await pg.transaction(async (tx) => {
      const invitation = await canJoin(dir, input, tx);
      const verified = await tx
        .delete(verifications)
        .where(
          and(
            eq(verifications.identifier, otpKey(input.email)),
            eq(verifications.value, input.code),
            gt(verifications.expiresAt, new Date()),
          ),
        )
        .returning({ id: verifications.id });
      ensure(verified.length, "验证码不正确或已过期");
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, input.email));
      ensure(!existing, "该邮箱已注册，请直接登录", 409);
      const { auth, headers } = client(req, tx);
      headers.set("x-verified-registration", input.email);
      const signup = await auth.api.signUpEmail({
        headers,
        body: { email: input.email, password: input.password, name: input.name },
        asResponse: true,
      });
      ensure(signup.ok, "该邮箱已注册或暂时无法注册，请尝试登录", 409);
      if (invitation) await finishInvitation(tx, invitation, input.email);
      return signup;
    });
    if (!result.headers.getSetCookie().length) {
      const { auth, headers } = client(req);
      const login = await auth.api.signInEmail({
        headers,
        body: { email: input.email, password: input.password },
        asResponse: true,
      });
      ensure(login.ok, "已完成注册，请使用邮箱和密码登录", 401);
      cookiesFrom(login.headers, res);
    } else cookiesFrom(result.headers, res);
    return { ok: true };
  });
  app.post("/api/auth/social", rate, async (req, res) => {
    const { auth, headers, origin } = client(req);
    const { provider } = z.object({ provider: z.enum(["google", "github"]) }).parse(req.body);
    ensure(site.social[provider], "当前站点未启用该登录方式");
    const result = await auth.api.signInSocial({
      headers,
      body: {
        provider,
        disableRedirect: true,
        callbackURL: origin + "/",
        errorCallbackURL: origin + "/login?error=social",
      },
      returnHeaders: true,
    });
    ensure(result.response.url, "授权服务暂时不可用，尝试邮箱登录");
    cookiesFrom(result.headers, res);
    return { url: result.response.url };
  });
  for (const path of ["callback/:provider", "reset-password/:token", "verify-email"]) {
    app.get("/api/auth/" + path, async (req, res) => {
      const { auth, headers, origin } = client(req);
      const incoming = new URL(req.url, origin);
      ensure(incoming.origin === origin, "无效回调");
      const result = await auth.handler(new Request(incoming, { headers }));
      cookiesFrom(result.headers, res);
      const next = result.headers.get("location");
      const location = next && URL.canParse(next, origin) ? new URL(next, origin) : null;
      return res
        .header("Referrer-Policy", "no-referrer")
        .redirect(location?.origin === origin ? location.href : "/login?error=invalid");
    });
  }
  app.post(
    "/api/auth/forgot",
    { config: { rateLimit: { max: 4, timeWindow: "10 minutes" } } },
    async (req) => {
      ensure(site.email, "当前未启用邮件服务", 503);
      const { auth, headers, origin } = client(req);
      const data = z.object({ email }).parse(req.body);
      const response = await auth.api.requestPasswordReset({
        headers,
        body: { email: data.email, redirectTo: origin + "/reset" },
        asResponse: true,
      });
      ensure(response.ok, "请稍后重试，或联系管理员检查邮件服务");
      return { ok: true };
    },
  );
  app.post("/api/auth/reset", rate, async (req) => {
    const { auth, headers } = client(req);
    const body = z.object({ newPassword: pass, token: z.string().min(1).max(512) }).parse(req.body);
    const result = await auth.api.resetPassword({ headers, body, asResponse: true });
    ensure(result.ok, "重置链接无效或已过期，请重新申请");
    return { ok: true };
  });
  app.post("/api/auth/password", rate, async (req, res) => {
    const user = sharedUser(req);
    const { auth, headers } = client(req);
    const data = z.object({ current: z.string().max(128), password: pass }).parse(req.body);
    const result = await auth.api.changePassword({
      headers,
      body: {
        currentPassword: data.current,
        newPassword: data.password,
        revokeOtherSessions: true,
      },
      asResponse: true,
    });
    ensure(result.ok, "修改失败，请确认原密码正确");
    cookiesFrom(result.headers, res);
    await audit(user.id, "更新密码", user.name);
    return { ok: true };
  });
  app.put("/api/auth/profile", rate, async (req) => {
    const user = sharedUser(req);
    const data = z
      .object({
        name: z.string().trim().min(1).max(40),
        username: z
          .string()
          .regex(/^[a-zA-Z0-9._-]{2,28}$/)
          .optional(),
        age: z.number().int().min(6).max(120).optional(),
      })
      .parse(req.body);
    ensure(data.name === user.name || data.name.length >= 2, "昵称至少需要 2 个字符");
    try {
      await dir.changeProfile(user.id, data.name, data.username, data.age);
    } catch (e) {
      ensure((e as { cause?: { code?: string } })?.cause?.code !== "23505", "用户名已被使用", 409);
      throw e;
    }
    return { ok: true };
  });
  app.post("/api/auth/logout", async (req, res) => {
    const { auth, headers } = client(req);

    const result = await auth.api.signOut({ headers, asResponse: true });
    cookiesFrom(result.headers, res);
    return { ok: true };
  });
  app.get("/api/auth/devices", async (req) => {
    const user = sharedUser(req);
    const { id, userId, userAgent, createdAt, expiresAt, updatedAt } = authSessions;
    const devices = await pg
      .select({ id, userAgent, createdAt, expiresAt, updatedAt })
      .from(authSessions)
      .where(and(eq(userId, user.id), gt(expiresAt, new Date())))
      .orderBy(sql`${updatedAt} desc`);
    return devices.map((d) => ({
      id: d.id,
      current: d.id === req.deviceId,
      agent: d.userAgent || "",
      created: d.createdAt.getTime(),
      seen: d.updatedAt.getTime(),
      expires: d.expiresAt.getTime(),
    }));
  });
  app.delete("/api/auth/devices/:id", async (req) => {
    const user = sharedUser(req),
      { id } = z.object({ id: z.string() }).parse(req.params);
    ensure(id !== req.deviceId, "请使用退出登录");
    const removed = await pg
      .delete(authSessions)
      .where(
        and(
          eq(authSessions.userId, user.id),
          ne(authSessions.id, req.deviceId),
          eq(authSessions.id, id),
        ),
      )
      .returning({ id: authSessions.id });
    ensure(removed.length, "此设备已退出登录", 404);
    return { ok: true };
  });
}
