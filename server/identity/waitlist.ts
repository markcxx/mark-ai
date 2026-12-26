import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ensure } from "../errors";
import { audit } from "../db";
import { registrationMode } from "./config";
import { verifiedAdmin } from "./admin";
import type { Directory } from "./directory";
import { users, waitlistEntries as entries, waitlistInvitations as invitations } from "./schema";
const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");
async function invite(dir: Directory, token: string) {
  const [row] = await dir.pg
    .select({
      id: invitations.id,
      entry: entries.id,
      email: entries.email,
      expires: invitations.expiresAt,
    })
    .from(invitations)
    .innerJoin(entries, eq(entries.id, invitations.waitlistEntryId))
    .where(
      and(
        eq(invitations.tokenHash, tokenDigest(token)),
        gt(invitations.expiresAt, new Date()),
        isNull(invitations.revokedAt),
        isNull(invitations.usedAt),
        inArray(entries.status, ["invited", "approved"]),
      ),
    )
    .limit(1);
  ensure(row, "邀请已失效，请联系管理员重新获取邀请", 404);
  return row;
}
export async function canJoin(dir: Directory, input: { email: string; invitation?: string }) {
  const mode = registrationMode(dir.site);
  ensure(mode !== "closed", "站点当前未开放注册", 403);
  if (!input.invitation) {
    ensure(mode === "open", "当前仅允许邀请注册", 403);
    return;
  }
  const invitation = await invite(dir, input.invitation);
  ensure(invitation.email === input.email, "请使用收到邀请的邮箱", 403);
  return invitation;
}
export async function finishInvitation(
  dir: Directory,
  invitation: Awaited<ReturnType<typeof invite>>,
  email: string,
) {
  const { pg } = dir;
  const [user] = await pg.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user) return;
  const now = new Date();
  await pg.update(invitations).set({ usedAt: now }).where(eq(invitations.id, invitation.id));
  await pg
    .update(entries)
    .set({ status: "registered", registeredUserId: user.id, updatedAt: now })
    .where(eq(entries.id, invitation.entry));
}
export function registerWaitlist(app: FastifyInstance, dir: Directory) {
  const { pg, site } = dir;
  const limited = { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } };
  app.post("/api/waitlist", limited, async (req) => {
    ensure(registrationMode(site) === "waitlist", "当前不接收申请", 403);
    const applicant = z
      .object({
        email: z.string().email().max(200).toLowerCase(),
        fullName: z.string().trim().min(1).max(40),
        message: z.string().trim().max(800).optional(),
      })
      .parse(req.body);
    await pg
      .insert(entries)
      .values({ id: randomUUID(), ...applicant })
      .onConflictDoNothing({ target: entries.email });
    return { ok: true };
  });
  app.get("/api/waitlist/invitations/:token", async (req) => {
    const row = await invite(
      dir,
      z.object({ token: z.string().min(20).max(300) }).parse(req.params).token,
    );
    return { email: row.email, expires: row.expires };
  });
  app.get("/api/admin/waitlist", async (req) => {
    verifiedAdmin(req);
    return pg
      .select({
        id: entries.id,
        name: entries.fullName,
        email: entries.email,
        message: entries.message,
        status: entries.status,
        time: entries.requestedAt,
      })
      .from(entries)
      .orderBy(desc(entries.requestedAt));
  });
  app.put("/api/admin/waitlist", async (req) => {
    const u = verifiedAdmin(req);
    const { id, action } = z
      .object({ id: z.string().max(120), action: z.enum(["reject", "invite", "revoke"]) })
      .parse(req.body);
    ensure(action !== "invite" || registrationMode(site) !== "closed", "需先开放邀请注册");
    const now = new Date(),
      status = action === "reject" ? "rejected" : action === "revoke" ? "pending" : "invited";
    const [entry] = await pg
      .update(entries)
      .set({ reviewedAt: now, reviewedBy: u.id, updatedAt: now, status })
      .where(and(eq(entries.id, id), isNull(entries.registeredUserId)))
      .returning({ id: entries.id });
    ensure(entry, "申请不存在或已注册", 409);
    await pg
      .update(invitations)
      .set({ revokedAt: now })
      .where(
        and(
          eq(invitations.waitlistEntryId, entry.id),
          isNull(invitations.revokedAt),
          isNull(invitations.usedAt),
        ),
      );
    await audit(
      u.id,
      action === "invite" ? "创建注册邀请" : action === "reject" ? "拒绝注册申请" : "撤销注册邀请",
      entry.id,
    );
    if (action !== "invite") return { ok: true };
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + site.ttl * 3600000);
    await pg.insert(invitations).values({
      id: randomUUID(),
      tokenHash: tokenDigest(token),
      waitlistEntryId: entry.id,
      createdBy: u.id,
      expiresAt,
    });
    return { ok: true, path: "/register?invite=" + encodeURIComponent(token), expiresAt };
  });
}
