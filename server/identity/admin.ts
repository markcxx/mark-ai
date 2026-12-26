import { and, count, eq, max, ne, or, isNull } from "drizzle-orm";
import { z } from "zod";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { admin } from "../auth";
import { ensure } from "../errors";
import { users, authSessions } from "./schema";
import { restricted, roleFor, registrationSettings } from "./config";
import { audit, editConfig } from "../db";
import { registrationLabels } from "../../shared/registration";
import type { Directory } from "./directory";

export function verifiedAdmin(req: FastifyRequest) {
  const member = admin(req);
  return member;
}
const identity = {
  id: users.id,
  name: users.fullName,
  email: users.email,
  role: users.role,
  created: users.createdAt,
  banned: users.banned,
  banExpires: users.banExpires,
  emailVerified: users.emailVerified,
};
export function registerDirectoryAdmin(app: FastifyInstance, { pg, site }: Directory) {
  app.get("/api/admin/directory", async (req) => {
    admin(req);
    const [row] = await pg.select({ total: count() }).from(users);
    return { total: row.total, shared: true };
  });
  app.get("/api/admin/users", async (req) => {
    verifiedAdmin(req);
    const rows = await pg
      .select({ ...identity, last: max(authSessions.updatedAt) })
      .from(users)
      .leftJoin(authSessions, eq(authSessions.userId, users.id))
      .groupBy(users.id)
      .orderBy(users.createdAt);
    return rows.map((u) => ({
      id: u.id,
      name: u.name || u.email.split("@")[0],
      email: u.email,
      role: roleFor(site, u),
      created: u.created.getTime(),
      seen: u.last?.getTime() || 0,
      enabled: !restricted(u),
    }));
  });
  app.put("/api/admin/users", async (req) => {
    const user = verifiedAdmin(req);
    const input = z
      .object({ id: z.string().max(128), enabled: z.boolean(), role: z.enum(["member", "admin"]) })
      .parse(req.body);
    const [target] = await pg.select(identity).from(users).where(eq(users.id, input.id));
    ensure(target && target.id !== user.id, "不能更改自己的权限", 403);
    const role = roleFor(site, target);
    ensure(role !== "owner", "不能修改站点所有者", 403);
    ensure(
      user.role === "owner" || (role === "member" && input.role === "member"),
      "仅所有者可管理管理员",
      403,
    );
    ensure(input.role !== "admin" || target.emailVerified, "请先完成邮箱验证");
    const changed = await pg
      .update(users)
      .set({
        role: input.role === "admin" ? "admin" : "user",
        banned: !input.enabled,
        banExpires: null,
        banReason: input.enabled ? null : "管理员停用",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(users.id, input.id),
          ne(users.id, user.id),
          or(eq(users.role, target.role || "user"), isNull(users.role)),
          eq(users.email, target.email),
        ),
      )
      .returning({ id: users.id });
    ensure(changed.length, "成员资料已变化，请刷新后重试", 409);
    if (!input.enabled) await pg.delete(authSessions).where(eq(authSessions.userId, input.id));
    await audit(user.id, input.enabled ? "更新用户" : "停用用户", target.name || target.id);
    return { ok: true };
  });
  app.get("/api/admin/registration", async (req) => {
    verifiedAdmin(req);
    return registrationSettings(site);
  });
  app.put("/api/admin/registration", async (req) => {
    const actor = verifiedAdmin(req);
    ensure(actor.role === "owner", "仅所有者可设置注册方式", 403);
    const input = z
      .object({
        mode: z.enum(["open", "waitlist", "closed"]),
        revision: z.number().int().nonnegative().optional(),
        inviteHours: z.number().int().min(1).max(720).optional(),
        requireMessage: z.boolean().optional(),
        notifyAdmins: z.boolean().optional(),
        emailInvites: z.boolean().optional(),
      })
      .parse(req.body);
    await editConfig(async (set, tx) => {
      const previous = registrationSettings(site);
      ensure(
        input.revision === undefined || input.revision === previous.revision,
        "注册设置已更改，请刷新后重试",
        409,
      );
      const { inviteHours, requireMessage, notifyAdmins, emailInvites } = { ...previous, ...input };
      set("registrationMode", input.mode);
      set("registrationOptions", { inviteHours, requireMessage, notifyAdmins, emailInvites });
      await audit(
        actor.id,
        "更新注册设置",
        registrationLabels[input.mode] + " · 邀请有效 " + inviteHours + " 小时",
        tx,
      );
    });
    return { ...registrationSettings(site), enabled: input.mode === "open" };
  });
}
