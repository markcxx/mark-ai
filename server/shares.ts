import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { db } from "./db";
import { documents, shares } from "./storage/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { actor } from "./auth";
import { ensure } from "./errors";
import type { Thread } from "../src/lib/types";

const key = z.string().uuid();
const create = z.object({
  thread: z.string().regex(/^[\w.-]{1,100}$/),
  lifetime: z.enum(["1", "7", "30", "never"]).default("never"),
  data: z.object({
    title: z.string().max(400),
    turns: z
      .array(
        z.object({
          question: z.string().max(500000),
          answer: z.string().max(1000000),
          model: z.string().max(320),
          files: z
            .array(z.object({ id: key }))
            .max(150)
            .optional(),
        }),
      )
      .min(1),
  }),
});
type SharedFile = { id: string; name: string; size: string };
export type PublicSnapshot = {
  expires?: number;
  title: string;
  turns: { question: string; answer: string; model: string; files?: SharedFile[] }[];
};

async function readShare(id: string) {
  const [row] = await db
    .select({ user: shares.user, data: shares.data })
    .from(shares)
    .where(eq(shares.id, id));
  ensure(row, "分享已撤销或不存在", 404);
  const data = row.data;
  ensure(!data.expires || data.expires > Date.now(), "分享已过期，请联系分享者获取新链接", 410);
  return { data, user: String(row.user) };
}

function threadFiles(t: Thread) {
  const ids = new Set<string>();
  for (const turn of t.turns) {
    for (const file of turn.files) ids.add(file.id);
    const current = turn.replies[turn.current];
    for (const block of current?.blocks || []) if (block.kind === "file") ids.add(block.file.id);
  }
  return ids;
}

export function registerShares(app: FastifyInstance) {
  app.post("/api/shares", async (req) => {
    const user = actor(req).id;
    const { thread, data, lifetime } = create.parse(req.body);
    ensure(
      data.turns.some((t) => t.question.trim() || t.answer.trim() || t.files?.length),
      "请选择要分享的问答或附件",
    );
    const threadOwner = and(eq(documents.user, user), eq(documents.id, "thread:" + thread));
    const [record] = await db
      .select({ data: documents.data, revision: documents.revision })
      .from(documents)
      .where(threadOwner);
    ensure(record, "请等待对话保存后再分享");
    const allowed = threadFiles(record.data as unknown as Thread);
    const now = Date.now(),
      shareId = randomUUID();
    const library = app.library(user);
    const shared = new Map<string, SharedFile>();
    const selected = new Set(data.turns.flatMap((t) => t.files?.map((f) => f.id) ?? []));
    if (selected.size) {
      for (const { id, name, size } of await library.list()) {
        if (selected.has(id) && allowed.has(id)) shared.set(id, { id, name, size });
      }
      ensure(shared.size === selected.size, "附件已移除或不属于该对话，请重新选择");
    }
    const payload: PublicSnapshot = {
      title: data.title,
      expires: lifetime === "never" ? undefined : now + Number(lifetime) * 86400000,
      turns: data.turns.map((t) => ({ ...t, files: t.files?.map(({ id }) => shared.get(id)!) })),
    };
    // Do not publish a share after the conversation has been deleted or edited.
    await db.transaction(async (tx) => {
      const [live] = await tx
        .select({ revision: documents.revision })
        .from(documents)
        .where(threadOwner)
        .for("share");
      ensure(live?.revision === record.revision, "对话已经变更，请重新分享", 409);
      await tx.insert(shares).values({ id: shareId, user, thread, created: now, data: payload });
    });
    return { id: shareId };
  });
  app.get("/api/shares", async (req) =>
    db
      .select({
        id: shares.id,
        created: shares.created,
        thread: shares.thread,
        title: sql<string>`${shares.data}->>'title'`,
        expires: sql<number | null>`(${shares.data}->>'expires')::double precision`,
      })
      .from(shares)
      .where(eq(shares.user, actor(req).id))
      .orderBy(desc(shares.created)),
  );
  app.get("/api/public/shares/:id", async (req) => {
    const { data, user } = await readShare(z.object({ id: key }).parse(req.params).id);
    if (data.turns.some((t) => t.files?.length)) {
      const available = new Set((await app.library(user).list()).map((f) => f.id));
      for (const turn of data.turns) turn.files = turn.files?.filter((f) => available.has(f.id));
    }
    return data;
  });
  app.get("/api/public/shares/:id/files/:fileId", async (req, reply) => {
    const { id, fileId } = z.object({ id: key, fileId: key }).parse(req.params);
    const { data, user } = await readShare(id);
    ensure(
      data.turns.some((t) => t.files?.some((f) => f.id === fileId)),
      "该附件未分享",
      404,
    );
    const library = app.library(user);
    const file = await library.get(fileId);
    return reply
      .header(
        "Content-Disposition",
        "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
      )
      .header("Content-Security-Policy", "default-src 'none'; sandbox")
      .header("Cross-Origin-Resource-Policy", "same-origin")
      .header("Content-Length", file.size)
      .type("application/octet-stream")
      .send(await library.read(file));
  });
  app.delete("/api/shares/:id", async (req) => {
    const { id } = z.object({ id: key }).parse(req.params);
    await db.delete(shares).where(and(eq(shares.user, actor(req).id), eq(shares.id, id)));
    return { ok: true };
  });
}
