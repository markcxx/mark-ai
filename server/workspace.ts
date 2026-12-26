import { draftEdits, applyDraftEdits } from "./drafts";
import type { Directory } from "./identity/directory";
import { previousPreferences } from "./identity/preferences";
import { directoryInfo, registrationMode } from "./identity/config";
import { channels, destinations, allowedLink, type Announcement } from "../shared/announcements";
import { registerShares } from "./shares";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { and, count, desc, eq, gte, like, ne, sql } from "drizzle-orm";
import { db, audit } from "./db";
import { users } from "./identity/schema";
import type { Database } from "./storage/postgres";
import { announcements, documents, events, shares, usageLog } from "./storage/schema";
import { actor, isAdmin, admin } from "./auth";
import { ensure } from "./errors";
import { publicCatalog, publicModelId } from "./catalog";
import { projectDocument } from "./model-references";

const docId = z
  .string()
  .regex(
    /^(?:thread:[\w.-]{1,100}|preferences|generation|assistants|skills|labels|inbox|memory|catalog|drafts)$/,
  );
const id = z.string().regex(/^[\w.-]{1,100}$/);
const saveRequest = z.object({
  id: docId,
  revision: z.number().int().nonnegative(),
  data: z.record(z.string(), z.unknown()).nullable(),
});
const docFor = (user: string, id: string) => and(eq(documents.user, user), eq(documents.id, id));
const docFields = { id: documents.id, revision: documents.revision, data: documents.data };
async function getDoc(conn: Database, user: string, id: string) {
  const [row] = await conn.select(docFields).from(documents).where(docFor(user, id));
  return row;
}
// Serialize creation of the first draft too: FOR UPDATE alone cannot lock a missing row.
async function lockDocument(tx: Database, user: string, id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user}),hashtext(${id}))`);
}

async function saveDocument(tx: Database, user: string, input: z.infer<typeof saveRequest>) {
  const { id, revision, data } = input;
  if (data && id.startsWith("thread:"))
    ensure(data.id === id.slice(7) && Array.isArray(data.turns), "会话标识无效");
  const ownsVersion = and(docFor(user, id), eq(documents.revision, revision));
  const conflict = "另一个窗口已修改该内容，请复制未保存的文字后刷新";
  if (!data) {
    if (!revision) ensure(!(await getDoc(tx, user, id)), conflict, 409);
    else {
      const removed = await tx.delete(documents).where(ownsVersion).returning({ id: documents.id });
      ensure(removed.length, conflict, 409);
    }
    if (id.startsWith("thread:"))
      await tx.delete(shares).where(and(eq(shares.user, user), eq(shares.thread, id.slice(7))));
    return { id, revision: 0 };
  }
  const next = { data, revision: revision + 1, updated: Date.now() };
  const result =
    revision === 0
      ? await tx
          .insert(documents)
          .values({ ...next, user, id })
          .onConflictDoNothing()
          .returning({ revision: documents.revision })
      : await tx
          .update(documents)
          .set(next)
          .where(ownsVersion)
          .returning({ revision: documents.revision });
  ensure(result.length, conflict, 409);
  return { id, revision: result[0].revision };
}
async function posts(all: boolean): Promise<Announcement[]> {
  const rows = await db
    .select({ data: announcements.data })
    .from(announcements)
    .where(all ? undefined : eq(announcements.published, true))
    .orderBy(desc(announcements.updated));
  return rows.map((p) => p.data);
}
async function usage(user: string) {
  const { model, kind, input, output, duration, time } = usageLog;
  const rows = await db
    .select({ model, kind, input, output, duration, time })
    .from(usageLog)
    .where(eq(usageLog.user, user))
    .orderBy(desc(time));
  return rows.map((row) => ({ ...row, model: publicModelId(row.model) }));
}
export function registerWorkspace(app: FastifyInstance, directory: Directory) {
  const site = directory.site;
  app.get("/api/status", async (req) => {
    actor(req);
    await db.execute(sql`select 1`);
    return { ok: 1 };
  });
  app.get("/api/bootstrap", async (req) => {
    const u = req.actor,
      owns = isAdmin(u);
    const library = u ? app.library(u.id, owns) : undefined;
    const [saved, files, metrics, notices] = await Promise.all([
      u
        ? db
            .select(docFields)
            .from(documents)
            .where(eq(documents.user, u.id))
            .orderBy(desc(documents.updated))
        : [],
      library?.list() ?? [],
      u ? usage(u.id) : [],
      posts(owns),
    ]);
    const docs: Awaited<ReturnType<typeof getDoc>>[] = [...saved];
    if (u && !docs.some((d) => d.id === "preferences")) {
      const data = await previousPreferences(directory.pg, u.id);
      if (Object.keys(data).length) docs.push({ id: "preferences", data, revision: 0 });
    }
    for (const doc of docs) projectDocument(doc.id, doc.data);
    return {
      actor: u,
      local: false,
      directory: directoryInfo(site),
      registration: registrationMode(site) === "open",
      catalog: publicCatalog(),
      fileLimits: library?.limits,
      files,
      usage: metrics,
      posts: notices.filter((p) => u || p.channel !== "inbox"),
      docs,
    };
  });
  app.get("/api/public/models", async () => publicCatalog());
  app.get("/api/storage", async (req) => {
    const user = actor(req).id;
    const library = app.library(user, isAdmin(req.actor));
    const [[sizes], items] = await Promise.all([
      db
        .select({
          threads:
            sql<number>`coalesce(sum(pg_column_size(${documents.data})) filter(where ${documents.id} like 'thread:%'),0)`.mapWith(
              Number,
            ),
          other:
            sql<number>`coalesce(sum(pg_column_size(${documents.data})) filter(where ${documents.id} not like 'thread:%'),0)`.mapWith(
              Number,
            ),
        })
        .from(documents)
        .where(eq(documents.user, user)),
      library.list(),
    ]);
    const files = ["upload", "output"].map((origin) => {
      const group = items.filter((f) => f.origin === origin);
      return { origin, count: group.length, bytes: group.reduce((n, f) => n + (f.bytes || 0), 0) };
    });
    return { ...sizes, files, limits: library.limits };
  });
  app.get("/api/usage", async (req) => usage(actor(req).id));
  app.get("/api/admin/overview", async () => {
    const since = Date.now() - 62 * 86400000;
    const { kind, input, output, time } = usageLog;
    const [rows, remote, members, [threads]] = await Promise.all([
      db
        .select({ kind, input, output, time })
        .from(usageLog)
        .where(gte(time, since))
        .orderBy(desc(time)),
      app.archive.totals(since),
      directory.activeUsers(),
      db.select({ n: count() }).from(documents).where(like(documents.id, "thread:%")),
    ]);
    return { rows, ...remote, users: members, files: remote.count, threads: threads.n };
  });
  app.get("/api/admin/audit", async () =>
    db
      .select({
        id: events.id,
        action: events.action,
        description: events.description,
        time: events.time,
        operator: users.fullName,
      })
      .from(events)
      .leftJoin(users, eq(users.id, events.user))
      .orderBy(desc(events.time))
      .limit(2000),
  );
  app.get("/api/announcements", async (req) => posts(isAdmin(actor(req))));
  app.put("/api/admin/announcements", async (req) => {
    const user = admin(req);
    const post = z
      .object({
        id,
        title: z.string().trim().min(1).max(120),
        body: z.string().trim().min(1).max(20000),
        published: z.boolean(),
        channel: z.enum(Object.keys(channels) as (keyof typeof channels)[]).default("inbox"),
        closable: z.boolean().default(true),
        destination: z.enum(Object.keys(destinations) as (keyof typeof destinations)[]),
        action: z.string().trim().max(24).optional(),
        url: z.string().trim().max(2048).optional(),
      })
      .parse(req.body);
    if (post.destination === "custom")
      ensure(
        post.action && post.url && allowedLink(post.url),
        "请填写按钮文字和有效的 HTTPS、站内或邮箱链接",
      );
    else {
      delete post.action;
      delete post.url;
    }
    await db.transaction(async (tx) => {
      const now = Date.now();
      if (post.published && post.channel !== "inbox") {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext('markai.announcements'),hashtext(${post.channel}))`,
        );
        await tx
          .update(announcements)
          .set({
            published: false,
            data: sql`jsonb_set(${announcements.data},'{published}','false'::jsonb)`,
          })
          .where(
            and(
              eq(announcements.published, true),
              ne(announcements.id, post.id),
              sql`${announcements.data}->>'channel'=${post.channel}`,
            ),
          );
      }
      const row = {
        id: post.id,
        data: { ...post, time: now },
        published: post.published,
        updated: now,
      };
      await tx
        .insert(announcements)
        .values(row)
        .onConflictDoUpdate({ target: announcements.id, set: row });
      await audit(user.id, post.published ? "发布公告" : "保存公告草稿", post.title, tx);
    });
    return posts(true);
  });
  app.delete("/api/admin/announcements/:id", async (req) => {
    const { id: key } = z.object({ id }).parse(req.params);
    await db.transaction(async (tx) => {
      await tx.delete(announcements).where(eq(announcements.id, key));
      await audit(admin(req).id, "删除公告", key, tx);
    });
    return posts(true);
  });
  app.patch("/api/documents/drafts", async (req) => {
    const user = actor(req);
    const edits = draftEdits.parse(req.body);
    return db.transaction(async (tx) => {
      await lockDocument(tx, user.id, "drafts");
      const prior = await getDoc(tx, user.id, "drafts");
      const drafts = applyDraftEdits(
        (prior?.data.drafts ?? {}) as Parameters<typeof applyDraftEdits>[0],
        edits,
      );
      return saveDocument(tx, user.id, {
        id: "drafts",
        data: { drafts },
        revision: prior?.revision ?? 0,
      });
    });
  });
  app.put("/api/documents", async (req) => {
    const user = actor(req);
    const data = saveRequest.parse(req.body);
    return db.transaction(async (tx) => {
      await lockDocument(tx, user.id, data.id);
      return saveDocument(tx, user.id, data);
    });
  });
  app.get("/api/documents/:id", async (req) => {
    const { id } = z.object({ id: docId }).parse(req.params);
    const row = await getDoc(db, actor(req).id, id);
    ensure(row, "会话不存在", 404);
    projectDocument(id, row.data);
    return row;
  });
  registerShares(app);
}
