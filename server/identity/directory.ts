import { betterAuth, APIError } from "better-auth";
import { admin } from "better-auth/plugins";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Database } from "../storage/postgres";
import { eq, or, isNull, lte, count } from "drizzle-orm";
import { users, authSessions, verifications, accounts } from "./schema";
import { registrationMode, roleFor, restricted, type AccountConfig } from "./config";
import { mailerFor, type Mailer } from "./mailer";
import { ensure } from "../errors";
import type { FastifyRequest, FastifyReply } from "fastify";

export type AccountsDatabase = Database;
export function createDirectory(
  site: AccountConfig,
  pg: AccountsDatabase,
  mail: Mailer = mailerFor(site),
) {
  const makeAuth = (origin: string, database = pg) =>
    betterAuth({
      appName: "MarkAI",
      baseURL: origin,
      secret: site.secret,
      trustedOrigins: [origin],
      // Retain the original site cookie name, with server-side session validation.
      logger: { disabled: true },
      database: drizzleAdapter(database, {
        provider: "pg",
        schema: {
          user: users,
          session: authSessions,
          account: accounts,
          verification: verifications,
        },
      }),
      databaseHooks: {
        user: {
          create: {
            before: async (user, ctx) => {
              // Only the server registration route can set this after consuming a verified code.
              const verified = ctx?.headers?.get("x-verified-registration") === user.email;
              if (!verified && registrationMode(site) !== "open")
                throw new APIError("FORBIDDEN", { message: "暂未开放注册" });
              return {
                data: {
                  ...user,
                  emailVerified: !!(verified || user.emailVerified),
                  role: site.administrators.includes(user.email.toLowerCase()) ? "admin" : "user",
                },
              };
            },
          },
        },
      },
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
        maxPasswordLength: 64,
        requireEmailVerification: site.verify,
        revokeSessionsOnPasswordReset: true,
        resetPasswordTokenExpiresIn: 3600,
        sendResetPassword: async ({ user, url }) => mail(user.email, { kind: "reset", url }),
      },
      emailVerification: {
        sendOnSignUp: false,
        sendOnSignIn: site.verify && !!site.email,
        expiresIn: 3600,
        sendVerificationEmail: async ({ user, url }) => mail(user.email, { kind: "verify", url }),
      },
      socialProviders: site.social,
      session: { cookieCache: { enabled: false }, expiresIn: 2 * 86400, updateAge: 12 * 3600 },
      account: { accountLinking: { enabled: true, trustedProviders: ["google", "github"] } },
      user: {
        fields: { image: "avatar", name: "fullName" },
        additionalFields: {
          username: { type: "string", required: false },
          age: { type: "number", required: false },
          profileCompleted: { type: "boolean", required: false, defaultValue: false, input: false },
        },
      },
      plugins: [admin({ defaultRole: "user", adminRole: "admin" })],
    });
  const cache = new Map<string, ReturnType<typeof makeAuth>>();
  function client(req: FastifyRequest, transaction?: AccountsDatabase) {
    const configured = site.origin;
    const host = req.headers.host || "";
    const local =
      /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) &&
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "");
    const origin = local
      ? req.protocol + "://" + host
      : configured && URL.canParse(configured)
        ? new URL(configured).origin
        : "";
    ensure(origin && new URL(origin).host === host, "请使用工作台配置的站点域名登录", 403);
    if (!cache.has(origin)) cache.set(origin, makeAuth(origin));
    // Registration passes its transaction so creating the account, redeeming the
    // invitation and consuming the code either all commit or all roll back.
    const auth = transaction ? makeAuth(origin, transaction) : cache.get(origin)!;
    const headers = new Headers({
      origin,
      "user-agent": req.headers["user-agent"] || "",
      cookie: req.headers.cookie || "",
    });
    return { auth, headers, origin };
  }
  async function identify(req: FastifyRequest, res: FastifyReply) {
    if (!Object.keys(req.cookies).some((k) => /^(?:__Secure-)?better-auth\.session_token$/.test(k)))
      return false;
    const { auth, headers } = client(req);
    const { response: session, headers: updated } = await auth.api.getSession({
      headers,
      query: { disableCookieCache: true },
      returnHeaders: true,
    });
    cookiesFrom(updated, res);
    if (!session) return false;
    const { user } = session;
    ensure(!restricted(user), "该账户已停用，请联系管理员", 403);
    const role = roleFor(site, user);
    const name = user.name || user.username || user.email.split("@")[0];
    const id = user.id;
    ensure(id !== "owner", "账号标识冲突，请联系管理员", 409);
    req.actor = {
      id,
      email: user.email,
      name,
      enabled: 1,
      role,
      created: new Date(user.createdAt).getTime(),
      seen: Date.now(),
      age: user.age ?? null,
      profileCompleted: !!user.profileCompleted,
      username: user.username || undefined,
      avatar: user.image || undefined,
    };
    req.deviceId = session.session.id;
    return true;
  }
  async function changeProfile(id: string, name: string, username?: string, age?: number) {
    const rows = await pg
      .update(users)
      .set({
        fullName: name,
        username,
        age,
        profileCompleted: age !== undefined ? true : undefined,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning({ id: users.id });
    ensure(rows.length, "无法保存个人资料", 404);
  }
  async function activeUsers() {
    const [row] = await pg
      .select({ total: count() })
      .from(users)
      .where(or(isNull(users.banned), eq(users.banned, false), lte(users.banExpires, new Date())));
    return row.total;
  }
  return { site, pg, mail, client, identify, changeProfile, activeUsers };
}
export type Directory = ReturnType<typeof createDirectory>;
export function cookiesFrom(headers: Headers, res: FastifyReply) {
  for (const value of headers.getSetCookie()) res.header("Set-Cookie", value);
}
