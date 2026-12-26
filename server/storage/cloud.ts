import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { bigint, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { AccountsDatabase } from "../identity/directory";
import { detectKind } from "../../shared/files";
import type { Stored } from "./files";
import type { Objects, R2Config } from "./r2";
import { ensure, RequestError } from "../errors";

// This is the existing site's storage_files table. Only private, ready
// attachments belong to the file library. Avatars and pending uploads do not.
const records = pgTable("storage_files", {
  id: text().primaryKey(),
  userId: text("user_id").notNull(),
  bucket: text().notNull(),
  objectKey: text("object_key").notNull(),
  name: text("original_name").notNull(),
  mime: text("content_type").notNull(),
  size: bigint({ mode: "number" }).notNull(),
  kind: text().notNull(),
  status: text().notNull(),
  created: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export function cloudArchive(
  pg: AccountsDatabase,
  settings: R2Config,
  objects: Objects,
  avatars?: Objects,
) {
  const { bucket } = settings;
  const ready = and(
    eq(records.bucket, bucket),
    eq(records.status, "ready"),
    eq(records.kind, "attachment"),
  );
  const owned = (user: string) => and(ready, eq(records.userId, user));
  const unpack = (row: typeof records.$inferSelect): Stored => {
    const artifact = row.objectKey.match(
      /^workbench\/v1\/output\/(html|text|code|markdown|image)\//,
    );
    const kind = artifact?.[1] === "html" ? "html" : detectKind(row.name, row.mime);
    return {
      id: row.id,
      user: row.userId,
      key: row.objectKey,
      name: row.name,
      kind,
      mime: row.mime,
      size: row.size,
      created: row.created.getTime(),
      origin: artifact ? "output" : "upload",
    };
  };
  async function list(user: string) {
    const rows = await pg.select().from(records).where(owned(user)).orderBy(desc(records.created));
    return rows.map(unpack);
  }
  async function find(user: string, id: string) {
    const [row] = await pg
      .select()
      .from(records)
      .where(and(owned(user), eq(records.id, id)))
      .limit(1);
    if (row) return unpack(row);
  }
  async function used(user: string, conn: AccountsDatabase = pg) {
    const [row] = await conn
      .select({ bytes: sql<number>`coalesce(sum(${records.size}),0)`.mapWith(Number) })
      .from(records)
      .where(
        and(
          eq(records.userId, user),
          eq(records.bucket, bucket),
          eq(records.kind, "attachment"),
          eq(records.status, "ready"),
        ),
      );
    return row.bytes;
  }
  async function save(file: Stored, body: Buffer, limit: number | null) {
    const key = "workbench/v1/" + file.origin + "/" + file.kind + "/" + file.id;
    await objects.put(key, file.mime, body);
    try {
      await pg.transaction(async (tx) => {
        if (limit !== null) {
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext('markai.files'),hashtext(${file.user}))`,
          );
          ensure(
            (await used(file.user, tx)) + file.size <= limit,
            "文件库空间不足，请先移除不需要的附件",
            413,
          );
        }
        await tx.insert(records).values({
          id: file.id,
          userId: file.user,
          bucket,
          objectKey: key,
          name: file.name,
          mime: file.mime,
          size: file.size,
          kind: "attachment",
          status: "ready",
          created: new Date(file.created),
        });
      });
    } catch (error) {
      // A dropped response can follow a committed insert. Verify before cleanup.
      const previous = await find(file.user, file.id);
      if (previous?.key !== key) {
        await objects.remove(key);
        if (error instanceof RequestError) throw error;
        throw new RequestError(502, "附件未能保存到文件库，请重试");
      }
    }
  }
  async function remove(file: Stored) {
    ensure(file.key, "文件位置已变化", 409);
    const filter = and(owned(file.user), eq(records.id, file.id), eq(records.objectKey, file.key));
    await objects.remove(file.key);
    return !!(await pg.delete(records).where(filter).returning({ id: records.id })).length;
  }
  async function totals(since: number) {
    const [stats, timestamps] = await Promise.all([
      pg
        .select({
          count: sql<number>`count(*)`.mapWith(Number),
          bytes: sql<number>`coalesce(sum(${records.size}),0)`.mapWith(Number),
        })
        .from(records)
        .where(ready),
      pg
        .select({ created: records.created })
        .from(records)
        .where(and(ready, gte(records.created, new Date(since)))),
    ]);
    return { ...stats[0], created: timestamps.map((t) => t.created.getTime()) };
  }
  async function updateAvatar(user: string, body: Buffer) {
    const destination = settings.avatars;
    ensure(destination && avatars, "头像服务暂不可用", 503);
    const id = randomUUID();
    const key = "avatars/workbench/" + id + ".webp";
    const url = destination.base + "/" + key;
    await avatars.put(key, "image/webp", body);
    try {
      // Publish the URL and add its storage record in a single PostgreSQL statement.
      await pg.execute(sql`WITH stored AS (
    INSERT INTO storage_files (id,user_id,bucket,object_key,original_name,content_type,size,kind,status)
    VALUES (${id},${user},${destination.bucket},${key},'avatar.webp','image/webp',${body.length},'avatar','ready') RETURNING user_id
   ) UPDATE users SET avatar=${url},updated_at=now() FROM stored WHERE users.id=stored.user_id`);
    } catch {
      const [stored] = await pg
        .select({ id: records.id })
        .from(records)
        .where(and(eq(records.id, id), eq(records.userId, user), eq(records.objectKey, key)));
      if (!stored) {
        await avatars.remove(key);
        throw new RequestError(502, "头像未能保存，请稍后重试");
      }
    }
    return url;
  }
  return { find, list, used, save, remove, totals, read: objects.get, settings, updateAvatar };
}
export type CloudArchive = ReturnType<typeof cloudArchive>;
