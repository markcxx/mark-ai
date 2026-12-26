import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../errors";
import { registrationMode, registrationSettings, tokenDigest } from "./config";
import type { Directory } from "./directory";
import type { Database } from "../storage/postgres";
import { users, waitlistEntries as entries, waitlistInvitations as invitations } from "./schema";
import { registerReviews } from "./reviews";

async function invite(pg: Database, token: string, lock: boolean) {
  const query = pg
    .select({
      id: invitations.id,
      entry: entries.id,
      email: entries.email,
      name: entries.fullName,
      expires: invitations.expiresAt,
    })
    .from(entries)
    .innerJoin(invitations, eq(entries.id, invitations.waitlistEntryId))
    .where(
      and(
        eq(invitations.tokenHash, tokenDigest(token)),
        gt(invitations.expiresAt, new Date()),
        isNull(invitations.revokedAt),
        isNull(invitations.usedAt),
        isNull(entries.registeredUserId),
        inArray(entries.status, ["invited", "approved"]),
      ),
    )
    .limit(1);
  // Review and registration serialize on the same application row.
  const [row] = await (lock ? query.for("update", { of: entries }) : query);
  ensure(row, "邀请已失效，请联系管理员重新获取邀请", 404);
  return row;
}

export async function canJoin(
  dir: Directory,
  input: { email: string; invitation?: string },
  tx?: Database,
) {
  const mode = registrationMode(dir.site);
  ensure(mode !== "closed", "站点当前未开放注册", 403);
  if (!input.invitation) {
    ensure(mode === "open", "请先申请加入等候名单，审核通过后使用邀请链接注册", 403);
    return;
  }
  const invitation = await invite(tx ?? dir.pg, input.invitation, !!tx);
  ensure(invitation.email === input.email, "请使用收到邀请的邮箱", 403);
  return invitation;
}

export async function finishInvitation(
  pg: Database,
  invitation: Awaited<ReturnType<typeof invite>>,
  email: string,
) {
  const [user] = await pg.select({ id: users.id }).from(users).where(eq(users.email, email));
  ensure(user, "未能完成注册，请重试", 409);
  const now = new Date();
  const redeemed = await pg
    .update(invitations)
    .set({ usedAt: now })
    .where(
      and(
        eq(invitations.id, invitation.id),
        isNull(invitations.usedAt),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, now),
      ),
    )
    .returning({ id: invitations.id });
  ensure(redeemed.length, "邀请已失效，请联系管理员重新获取邀请", 409);
  await pg
    .update(entries)
    .set({ status: "registered", registeredUserId: user.id, updatedAt: now })
    .where(eq(entries.id, invitation.entry));
}

const application = z.object({
  email: z.string().trim().email().max(200).toLowerCase(),
  fullName: z.string().trim().max(40).optional(),
  message: z.string().trim().max(800).optional(),
});
export function registerWaitlist(app: FastifyInstance, dir: Directory) {
  const { pg, site } = dir;
  const limited = { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } };
  app.post("/api/waitlist", limited, async (req) => {
    const settings = registrationSettings(site);
    ensure(settings.mode === "waitlist", "当前不接收申请", 403);
    const { email, fullName, message } = application.parse(req.body);
    ensure(!settings.requireMessage || !!message, "请填写申请说明");
    const [existing] = await pg
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    // Do not disclose whether the address is already registered or pending.
    if (existing) return { ok: true };
    const now = new Date();
    const applicant = { fullName: fullName || null, message: message || null };
    const [accepted] = await pg
      .insert(entries)
      .values({ id: randomUUID(), email, ...applicant })
      .onConflictDoUpdate({
        target: entries.email,
        set: {
          ...applicant,
          requestedAt: now,
          updatedAt: now,
          status: "pending",
          reviewedAt: null,
          reviewedBy: null,
          reviewNote: null,
        },
        setWhere: and(
          isNull(entries.registeredUserId),
          sql`(
          ${entries.status} in ('rejected','cancelled','expired') OR
          (${entries.status} = 'invited' AND NOT EXISTS (
            SELECT 1 FROM ${invitations} wi WHERE wi.waitlist_entry_id = ${entries.id}
            AND wi.revoked_at IS NULL AND wi.used_at IS NULL AND wi.expires_at > now()
          ))
        )`,
        ),
      })
      .returning({ id: entries.id });
    if (accepted && settings.notifyAdmins && site.email && site.administrators.length) {
      const link = new URL("/admin/members", site.origin).href;
      // The queue is authoritative even if the notification mailbox is unavailable.
      await Promise.all(
        site.administrators.map((address) =>
          dir
            .mail(address, { kind: "application", email, name: fullName, message, url: link })
            .catch(() => console.warn("等候名单通知未发送，请检查邮件配置")),
        ),
      );
    }
    return { ok: true };
  });
  app.get("/api/waitlist/invitations/:token", async (req, reply) => {
    ensure(registrationMode(site) !== "closed", "站点当前未开放注册", 403);
    const row = await invite(
      pg,
      z.object({ token: z.string().min(20).max(300) }).parse(req.params).token,
      false,
    );
    reply.header("Cache-Control", "no-store");
    return { email: row.email, name: row.name, expires: row.expires };
  });
  registerReviews(app, dir);
}
