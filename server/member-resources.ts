import { and, count, desc, eq, gt, inArray, like, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { documents, shares } from "./storage/schema";
import { verifiedAdmin } from "./identity/admin";
import { authSessions, users } from "./identity/schema";
import type { Directory } from "./identity/directory";
import { roleFor } from "./identity/config";
import { db, audit } from "./db";
import { ensure } from "./errors";
import { resourceLabels, type MemberResources } from "../shared/member-resources";

const scope = z.object({
  user: z.string().min(1).max(128),
  kind: z.enum(["devices", "files", "threads"]),
});
const query = scope.extend({ page: z.coerce.number().int().min(1).max(1000000).default(1) });
const selection = scope.extend({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(150),
        revision: z.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(20),
});
const limit = 20;
function windowFor(total: number, requested: number) {
  const pages = Math.max(1, Math.ceil(total / limit)),
    page = Math.min(requested, pages);
  return { page, pages, total, offset: (page - 1) * limit };
}

async function authorize(req: FastifyRequest, id: string, dir: Directory) {
  const operator = verifiedAdmin(req);
  ensure(id !== operator.id, "请在个人设置中管理自己的数据", 403);

  const [target] = await dir.pg
    .select({ email: users.email, emailVerified: users.emailVerified, role: users.role })
    .from(users)
    .where(eq(users.id, id));
  ensure(target, "找不到这名成员", 404);
  const role = roleFor(dir.site, target);
  ensure(
    role !== "owner" && (operator.role === "owner" || role === "member"),
    "没有权限管理此成员",
    403,
  );
  return operator.id;
}

// Metadata only. Never fetch file contents or historical messages.
export function registerMemberResources(app: FastifyInstance, dir: Directory) {
  const path = "/api/admin/member-resources";
  app.get(path, async (req): Promise<MemberResources> => {
    const { kind, user, page: requested } = query.parse(req.query);
    await authorize(req, user, dir);
    if (kind === "devices") {
      const filter = and(eq(authSessions.userId, user), gt(authSessions.expiresAt, new Date()));
      const [row] = await dir.pg.select({ n: count() }).from(authSessions).where(filter);
      const { total, page, pages, offset } = windowFor(row.n, requested);
      const devices = await dir.pg
        .select({
          id: authSessions.id,
          agent: authSessions.userAgent,
          time: authSessions.updatedAt,
        })
        .from(authSessions)
        .where(filter)
        .orderBy(desc(authSessions.updatedAt))
        .offset(offset)
        .limit(limit);
      return {
        items: devices.map((d) => ({ id: d.id, name: d.agent || "", time: d.time.getTime() })),
        page,
        pages,
        total,
      };
    }
    if (kind === "threads") {
      const filter = and(eq(documents.user, user), like(documents.id, "thread:%"));
      const [row] = await db.select({ n: count() }).from(documents).where(filter);
      const { total, page, pages, offset } = windowFor(row.n, requested);
      const { id, revision, updated, data } = documents;
      const rows = await db
        .select({
          id,
          revision,
          updated,
          name: sql<string>`${data}->>'title'`,
          count: sql<number>`jsonb_array_length(${data}->'turns')`,
          removed: sql<boolean>`coalesce((${data}->>'removed')::boolean,false)`,
        })
        .from(documents)
        .where(filter)
        .orderBy(desc(updated), id)
        .limit(limit)
        .offset(offset);
      return {
        total,
        page,
        pages,
        items: rows.map((r) => ({
          id: String(r.id),
          revision: Number(r.revision),
          time: Number(r.updated),
          name: String(r.name || "新对话").slice(0, 160),
          count: Number(r.count),
          removed: !!r.removed,
        })),
      };
    }
    const files = await app.library(user).list();
    const { total, page, pages, offset } = windowFor(files.length, requested);
    return {
      cloud: !!app.archive,
      total,
      page,
      pages,
      bytes: files.reduce((n, f) => n + (f.bytes || 0), 0),
      items: files.slice(offset, offset + limit).map((f) => ({
        id: f.id,
        name: f.name,
        time: f.createdAt,
        size: f.bytes || 0,
        output: f.origin === "output",
      })),
    };
  });
  app.delete(path, async (req) => {
    const { kind, user, items } = selection.parse(req.body);
    const operator = await authorize(req, user, dir);
    const ids = [...new Set(items.map((i) => i.id))];
    let changed = 0;
    if (kind === "devices") {
      const result = await dir.pg
        .delete(authSessions)
        .where(and(eq(authSessions.userId, user), inArray(authSessions.id, ids)))
        .returning({ id: authSessions.id });
      changed = result.length;
    } else if (kind === "threads") {
      await db.transaction(async (tx) => {
        for (const { id, revision } of [...items].sort((a, b) => a.id.localeCompare(b.id))) {
          ensure(/^thread:[\w.-]{1,100}$/.test(id) && revision, "请重新选择对话");
          const deleted = await tx
            .delete(documents)
            .where(
              and(eq(documents.user, user), eq(documents.id, id), eq(documents.revision, revision)),
            )
            .returning({ id: documents.id });
          ensure(deleted.length === 1, "对话已更改，请刷新后重试", 409);
          await tx.delete(shares).where(and(eq(shares.user, user), eq(shares.thread, id.slice(7))));
          changed++;
        }
      });
    } else {
      for (const id of ids) {
        if (await app.library(user).remove(id)) changed++;
      }
    }
    ensure(changed, "所选项目已不存在", 404);
    await audit(
      operator,
      kind === "devices" ? "退出成员设备" : "移除成员" + resourceLabels[kind],
      user + " · " + changed + " 项",
    );
    return { changed };
  });
}
