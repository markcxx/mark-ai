import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../errors";
import { audit } from "../db";
import { admin } from "../auth";
import { registrationSettings, tokenDigest } from "./config";
import type { Directory } from "./directory";
import { users, waitlistEntries as entries, waitlistInvitations as invitations } from "./schema";

const review = z.object({
  id: z.string().min(1).max(120),
  action: z.enum(["reject", "invite", "revoke"]),
  note: z.string().trim().max(500).optional(),
  updated: z.string().datetime().optional(),
});
const actions = { invite: "发送注册邀请", reject: "拒绝注册申请", revoke: "撤销注册邀请" };

export function registerReviews(app: FastifyInstance, dir: Directory) {
  const { pg, site } = dir;
  app.get("/api/admin/waitlist", async (req) => {
    admin(req);
    const rows = await pg
      .select({
        id: entries.id,
        name: entries.fullName,
        email: entries.email,
        message: entries.message,
        status: entries.status,
        note: entries.reviewNote,
        time: entries.requestedAt,
        updated: entries.updatedAt,
        expires: invitations.expiresAt,
        sent: invitations.sentAt,
      })
      .from(entries)
      .leftJoin(
        invitations,
        and(
          eq(entries.id, invitations.waitlistEntryId),
          isNull(invitations.revokedAt),
          isNull(invitations.usedAt),
        ),
      )
      .orderBy(desc(entries.requestedAt), desc(invitations.createdAt));
    const latest = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (latest.has(row.id)) continue;
      if (row.status === "invited" && (!row.expires || row.expires.getTime() <= Date.now()))
        row.status = "expired";
      latest.set(row.id, row);
    }
    return [...latest.values()];
  });

  app.put("/api/admin/waitlist", async (req, reply) => {
    const actor = admin(req);
    const { id, action, note, updated } = review.parse(req.body);
    const policy = registrationSettings(site);
    ensure(action !== "invite" || policy.mode === "waitlist", "请先启用等候名单", 409);
    const issued = await pg.transaction(async (tx) => {
      const [entry] = await tx.select().from(entries).where(eq(entries.id, id)).for("update");
      ensure(
        entry && !entry.registeredUserId && entry.status !== "registered",
        "申请不存在或已完成注册",
        409,
      );
      ensure(
        !updated || entry.updatedAt.getTime() === Date.parse(updated),
        "申请已被处理，请刷新后重试",
        409,
      );
      if (action === "revoke") ensure(entry.status === "invited", "该邀请已失效", 409);
      const [member] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, entry.email));
      ensure(!member, "该邮箱已经注册", 409);
      const now = new Date();
      const status =
        action === "reject" ? "rejected" : action === "revoke" ? "approved" : "invited";
      await tx
        .update(entries)
        .set({
          reviewedAt: now,
          reviewedBy: actor.id,
          updatedAt: now,
          status,
          reviewNote: note === undefined ? entry.reviewNote : note || null,
        })
        .where(eq(entries.id, id));
      await tx
        .update(invitations)
        .set({ revokedAt: now })
        .where(
          and(
            eq(invitations.waitlistEntryId, id),
            isNull(invitations.revokedAt),
            isNull(invitations.usedAt),
          ),
        );
      await audit(actor.id, actions[action], entry.id, tx);
      if (action !== "invite") return;
      const token = randomBytes(32).toString("base64url");
      const invitationId = randomUUID();
      const expiresAt = new Date(now.getTime() + policy.inviteHours * 3600000);
      await tx.insert(invitations).values({
        id: invitationId,
        tokenHash: tokenDigest(token),
        waitlistEntryId: id,
        createdBy: actor.id,
        expiresAt,
      });
      return {
        invitationId,
        expiresAt,
        email: entry.email,
        path: "/register?invite=" + encodeURIComponent(token),
      };
    });
    if (!issued) return { ok: true };
    const { path, email, expiresAt, invitationId } = issued;
    const url = new URL(path, site.origin).href;
    let delivery: "manual" | "sent" | "failed" = "manual";
    if (policy.emailInvites && policy.mail) {
      try {
        await dir.mail(email, { kind: "invitation", url, hours: policy.inviteHours });
        delivery = "sent";
      } catch {
        delivery = "failed";
      }
      if (delivery === "sent")
        await pg
          .update(invitations)
          .set({ sentAt: new Date() })
          .where(eq(invitations.id, invitationId));
    }
    reply.header("Cache-Control", "no-store");
    return { ok: true, path, url, expiresAt, delivery };
  });
}
