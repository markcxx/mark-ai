import { createServerApp } from "../server/runtime";
import { registerStatic } from "../server/static";
import { db } from "../server/db";
import { storageSettings } from "../server/environment";
import { connectR2 } from "../server/storage/r2";
import { facilities, routeFor } from "../server/catalog";
import { sql } from "drizzle-orm";
import assert from "node:assert/strict";

let stage = "连接工作台";
async function main() {
  const app = await createServerApp(process.env);
  try {
    stage = "检查旧站表";
    await db.execute(sql`SELECT id,email_verified,profile_completed from public.users limit 0`);
    await db.execute(
      sql`SELECT id,user_id,object_key,kind,status from public.storage_files limit 0`,
    );
    await db.execute(
      sql`SELECT user_id,language_model,default_model from public.user_settings limit 0`,
    );
    await db.execute(sql`SELECT id,user_id,expires_at from public.auth_sessions limit 0`);
    await db.execute(
      sql`SELECT id, email, status, review_note, registered_user_id, updated_at FROM public.waitlist_entries LIMIT 0`,
    );
    await db.execute(
      sql`SELECT waitlist_entry_id, token_hash, expires_at, used_at, revoked_at, sent_at FROM public.waitlist_invitations LIMIT 0`,
    );
    stage = "读取文件桶";
    const storage = storageSettings(process.env);
    for (const bucket of [storage.bucket, storage.avatars?.bucket]) {
      if (!bucket) continue;
      const objects = connectR2({ ...storage, bucket });
      try {
        await objects.check();
      } finally {
        objects.close();
      }
    }
    stage = "验证前端和访客权限";
    await registerStatic(app);
    const home = await app.inject({ url: "/", headers: { accept: "text/html" } });
    assert(home.statusCode === 200 && home.body.includes("/assets/"));
    const res = await app.inject({ url: "/api/bootstrap" });
    assert(res.statusCode === 200);
    const boot = res.json();
    assert(!boot.actor && !boot.local && boot.directory && !boot.docs.length && !boot.files.length);
    assert(!boot.catalog.channels && !boot.catalog.routes && !boot.catalog.checks);
    const admin = await app.inject({ url: "/api/admin/catalog" });
    assert(admin.statusCode === 401);
    stage = "验证注册方式和模型榜单";
    assert(boot.registration === (boot.directory.mode === "open"));
    assert((await app.inject({ url: "/api/admin/registration" })).statusCode === 401);
    assert((await app.inject({ url: "/api/admin/waitlist" })).statusCode === 401);
    const rankings = await app.inject({ url: "/api/public/rankings" });
    assert(rankings.statusCode === 200);
    if (rankings.json().count) {
      const chart = await app.inject({ url: "/api/public/rankings/chart?plot=bars&width=800" });
      assert(
        chart.statusCode === 200 && chart.json().image?.startsWith("data:image/svg+xml;base64,"),
      );
    }
    stage = "验证模型和默认服务";
    const ids = boot.catalog.providers.flatMap((p: { models: { id: string }[] }) =>
      p.models.map((m) => m.id),
    );
    assert(ids.length && ids.length === new Set(ids).size);
    const { title, translation } = facilities();
    for (const key of [title, translation]) {
      if (key) assert(!routeFor(key, true).model.image);
    }
    console.log("站点账号、文件桶、访客权限及默认服务检查通过，已发布 " + ids.length + " 个型号。");
  } finally {
    await app.close();
  }
}
main().catch(() => {
  console.error(stage + "失败，保留当前版本。");
  process.exitCode = 1;
});
