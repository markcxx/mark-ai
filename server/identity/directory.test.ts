import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { migrate } from "../storage/postgres";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { users, accounts, authSessions, verifications } from "./schema";
import { renderAccountEmail } from "./email-template";
import { hashPassword } from "better-auth/crypto";
import type { FastifyInstance } from "fastify";
import type { AccountConfig } from "./config";

const connection = new PGlite();
const pg = drizzle(connection);
const email = "owner@example.test";
const password = randomUUID();
const mail: string[] = [];
const bucket = new Map<string, Buffer>();
const demoArchive = {
  get: async (key: string) => {
    if (!bucket.has(key)) throw Error("missing");
    return bucket.get(key)!;
  },
  put: async (key: string, _mime: string, bytes: Buffer) => {
    bucket.set(key, bytes);
  },
  remove: async (key: string) => {
    bucket.delete(key);
  },
};
const site: AccountConfig = {
  secret: randomUUID(),
  origin: "https://site.example.test",
  mode: "open",
  verify: false,
  social: {},
  ttl: 36,
  administrators: [email],
};
let app: FastifyInstance;
const headers = { "x-markai": "workspace", host: "localhost", origin: "http://localhost" };
const post = (path: string, payload: Record<string, string>, cookie = "") =>
  app.inject({
    method: "POST",
    url: "/api/auth/" + path,
    headers: { ...headers, cookie },
    payload,
  });
const get = (path: string, cookie = "") =>
  app.inject({ method: "GET", url: "/api/" + path, headers: { ...headers, cookie } });
const session = (r: { cookies: { name: string; value: string }[] }) =>
  r.cookies.map((c) => c.name + "=" + c.value).join("; ");

beforeAll(async () => {
  await connection.exec(readFileSync("server/identity/accounts.test.sql", "utf8"));
  // Fixture uses the upstream library for the existing credential format.
  await connection.query(
    "INSERT INTO users(id,email,full_name,email_verified) VALUES('old-member',$1,'旧账号',true)",
    [email],
  );
  await connection.query(
    "INSERT INTO accounts(id,account_id,provider_id,user_id,password) VALUES('old-account','old-member','credential','old-member',$1)",
    [await hashPassword(password)],
  );
  await connection.query(
    "INSERT INTO user_settings(user_id,general,language_model,speech) VALUES('old-member',$1,$2,$3)",
    [
      JSON.stringify({
        themeMode: "dark",
        translationModelKey: "vendor:foo/bar",
        primaryColor: "cyan",
      }),
      JSON.stringify({ personalizationEnabled: false, customInstructions: "不该使用的旧指令" }),
      JSON.stringify({ voice: "Cherry" }),
    ],
  );
  const { createDirectory } = await import("./directory");
  const { createApi } = await import("../app");
  const { saveConfig, initializeDatabase } = await import("../db");
  await migrate(pg);
  await initializeDatabase(pg, site.secret);
  await saveConfig("model-aliases", { "vendor/foo/bar": "openai/imported" });
  const dir = createDirectory(site, pg, async (_email, template) => {
    mail.push(renderAccountEmail(template).text);
  });
  const { cloudArchive } = await import("../storage/cloud");
  const archive = cloudArchive(
    pg,
    {
      bucket: "private",
      region: "auto",
      endpoint: "https://storage.example.test",
      accessKeyId: "test-only",
      secretAccessKey: "test-only",
      maxTotal: 150,
      maxFile: 128,
      maxAvatar: 1024 * 1024,
      avatars: { bucket: "avatars", base: "https://avatars.example.test" },
    },
    demoArchive,
    demoArchive,
  );
  app = await createApi(dir, archive);
  await app.ready();
}, 35000);
afterAll(async () => {
  await app?.close();
  await connection.close();
});
describe("existing MarkAI account directory", () => {
  it("accepts a valid HTTPS session issued by the preceding site and respects revocation", async () => {
    const previous = betterAuth({
      baseURL: site.origin,
      secret: site.secret,
      trustedOrigins: [site.origin],
      database: drizzleAdapter(pg, {
        provider: "pg",
        schema: {
          user: users,
          session: authSessions,
          account: accounts,
          verification: verifications,
        },
      }),
      user: { fields: { image: "avatar", name: "fullName" } },
      session: { cookieCache: { enabled: true, maxAge: 120 } },
      emailAndPassword: { enabled: true },
    });
    const response = await previous.api.signInEmail({
      body: { email, password },
      headers: new Headers({ origin: site.origin }),
      asResponse: true,
    });
    expect(response.ok).toBe(true);
    const cookie = response.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
    expect(cookie).toContain("__Secure-better-auth.session_token=");
    const boot = () =>
      app.inject({
        url: "/api/bootstrap",
        headers: { host: "site.example.test", origin: site.origin, cookie },
      });
    expect((await boot()).json().actor?.id).toBe("old-member");
    await connection.query("DELETE FROM auth_sessions WHERE user_id='old-member'");
    expect((await boot()).json().actor).toBeNull();
  });
  it("looks up an existing account, keeps the old ID, and enforces revocation", async () => {
    const guest = (await get("bootstrap")).json();
    expect(guest.actor).toBeNull();
    expect(guest.directory.mode).toBe("open");
    const denied = await post("login", { email, password: "incorrect" });
    expect(denied.statusCode).toBe(401);
    const result = await post("login", { email, password });
    expect(result.statusCode, result.body).toBe(200);
    const cookie = session(result);
    const profile = await get("bootstrap", cookie);
    expect(profile.json().actor).toMatchObject({ id: "old-member", name: "旧账号", role: "owner" });
    expect(profile.body).not.toContain(password);
    expect(profile.body).not.toContain("vendor/foo/bar");
    expect(profile.json().docs[0]).toMatchObject({
      revision: 0,
      id: "preferences",
      data: {
        theme: "dark",
        accent: "sky",
        auxiliary: { translate: "openai/imported" },
        cloudVoice: "Cherry",
      },
    });
    expect(profile.body).not.toContain("不该使用的旧指令");
    expect((await get("admin/overview", cookie)).json().users).toBe(1);
    expect((await get("admin/users", cookie)).json()).toHaveLength(1);
    const devices = await get("auth/devices", cookie);
    expect(devices.json()[0].current).toBe(true);
    expect(devices.body).not.toContain("token");
    await post("logout", {}, cookie);
    expect((await get("bootstrap", cookie)).json().actor).toBeNull();
  });
  it("changes legacy account fields individually and never inserts a username from the user id", async () => {
    const cookie = session(await post("login", { email, password }));
    const update = (payload: object) =>
      app.inject({
        method: "PUT",
        url: "/api/auth/profile",
        headers: { ...headers, cookie },
        payload,
      });
    expect((await update({ name: "旧账号", age: 5 })).statusCode).toBe(400);
    expect((await update({ name: "旧账号", age: 32 })).statusCode).toBe(200);
    const next = (await get("bootstrap", cookie)).json().actor;
    expect(next).toMatchObject({ id: "old-member", age: 32, profileCompleted: true });
    expect(next.username).toBeUndefined();
    expect((await update({ name: "旧账号", username: "my-handle" })).statusCode).toBe(200);
    expect((await get("bootstrap", cookie)).json().actor).toMatchObject({
      username: "my-handle",
      age: 32,
    });
    await post("logout", {}, cookie);
  });
  it("scopes member resources to a verified administrator and new workspace records", async () => {
    const email2 = "resource@example.test";
    await connection.query(
      "INSERT INTO users(id,email,full_name,email_verified) VALUES('resource',$1,'临时成员',true)",
      [email2],
    );
    await connection.query(
      "INSERT INTO accounts(id,account_id,provider_id,user_id,password) VALUES('resource-account','resource','credential','resource',$1)",
      [await hashPassword(password)],
    );
    const adminCookie = session(await post("login", { email, password }));
    const memberCookie = session(await post("login", { email: email2, password }));
    const list = (kind: string, cookie = adminCookie, user = "resource") =>
      get("admin/member-resources?kind=" + kind + "&user=" + user, cookie);
    const remove = (kind: string, items: unknown[]) =>
      app.inject({
        method: "DELETE",
        url: "/api/admin/member-resources",
        headers: { ...headers, cookie: adminCookie },
        payload: { kind, user: "resource", items },
      });
    const write = (revision: number) =>
      app.inject({
        method: "PUT",
        url: "/api/documents",
        headers: { ...headers, cookie: memberCookie },
        payload: {
          id: "thread:topic",
          revision,
          data: { id: "topic", title: "演示会话", turns: [{ prompt: "不出现在后台的正文" }] },
        },
      });
    expect((await list("devices", memberCookie)).statusCode).toBe(403);
    expect((await list("devices", adminCookie, "old-member")).statusCode).toBe(403);
    expect((await write(0)).statusCode).toBe(200);
    const result = await list("threads");
    expect(result.json().items[0]).toMatchObject({ name: "演示会话", count: 1, revision: 1 });
    expect(result.body).not.toContain("不出现在后台的正文");
    expect((await write(1)).statusCode).toBe(200);
    expect((await remove("threads", result.json().items)).statusCode).toBe(409);
    expect((await remove("threads", (await list("threads")).json().items)).statusCode).toBe(200);
    expect((await list("threads")).json().total).toBe(0);
    const file = await app.inject({
      method: "POST",
      url: "/api/artifacts",
      headers: { ...headers, cookie: memberCookie },
      payload: { name: "测试.md", kind: "markdown", content: "不出现在列表中的文字" },
    });
    expect(file.statusCode).toBe(200);
    const files = await list("files");
    expect(files.json().total).toBe(1);
    expect(files.body).not.toContain("不出现在列表中的文字");
    expect((await remove("files", files.json().items)).statusCode).toBe(200);
    expect((await get("files/" + file.json().id, memberCookie)).statusCode).toBe(404);
    const devices = await list("devices");
    expect(devices.body).not.toContain("token");
    expect(devices.json().total).toEqual(1);
    expect((await remove("devices", devices.json().items)).statusCode).toBe(200);
    expect((await get("bootstrap", memberCookie)).json().actor).toBeNull();
    expect((await get("bootstrap", adminCookie)).json().actor.id).toEqual("old-member");
  });
  it("only registers with a confirmed email and keeps members out of admin", async () => {
    const email = "member@example.test";
    expect((await post("code", { email })).statusCode).toBe(200);
    const code = mail.at(-1)!.match(/\d{6}/)![0];
    const result = await post("register", { email, password, name: "注册测试", code });
    expect(result.statusCode, result.body).toBe(200);
    const cookie = session(result);
    expect((await get("bootstrap", cookie)).json().actor?.role).toEqual("member");
    expect((await get("admin/overview", cookie)).statusCode).toBe(403);
    expect((await get("admin/catalog", cookie)).statusCode).toBe(403);
    expect((await get("admin/catalog")).statusCode).toBe(401);
    expect((await post("register", { email, password, name: "注册测试", code })).statusCode).toBe(
      400,
    );
    const check = await connection.query("SELECT email_verified FROM users WHERE email=$1", [
      email,
    ]);
    expect(check.rows[0]).toEqual({ email_verified: true });
    await connection.query("UPDATE users SET banned=true WHERE email=$1", [email]);
    expect((await get("bootstrap", cookie)).statusCode).toBe(403);
  });
});
it("keeps existing cloud attachments scoped, excludes pending objects and enforces quota for concurrent writes", async () => {
  const member = "reader";
  const id = randomUUID(),
    pending = randomUUID();
  const email = "reader@example.test";
  await connection.query(
    "INSERT INTO users(id,email,full_name,email_verified) VALUES('reader',$1,'阅读者',true)",
    [email],
  );
  await connection.query(
    "INSERT INTO accounts(id,account_id,provider_id,user_id,password) VALUES('reader-account','reader','credential','reader',$1)",
    [await hashPassword(password)],
  );
  const cookie = session(await post("login", { email, password }));
  const admin = session(await post("login", { email: "owner@example.test", password }));
  const source = Buffer.from("上次的说明");
  bucket.set("legacy/notes", source);
  await connection.query(
    "INSERT INTO storage_files(id,user_id,bucket,object_key,original_name,content_type,size,status) VALUES($1,$2,'private','legacy/notes','项目说明.md','text/markdown',$3,'ready'),($4,$2,'private','pending','待上传.txt','text/plain',12,'pending')",
    [id, member, source.length, pending],
  );
  const bootstrap = await get("bootstrap", cookie);
  expect(bootstrap.statusCode).toBe(200);
  expect(bootstrap.json().files).toEqual([
    expect.objectContaining({ id, name: "项目说明.md", cloud: true, kind: "markdown" }),
  ]);
  expect(bootstrap.body).not.toContain("legacy/notes");
  expect(bootstrap.body).not.toContain("test-only");
  expect(bootstrap.json().fileLimits).toMatchObject({ maxFile: 128, maxTotal: 150, cloud: true });
  expect((await get("files/" + id, cookie)).body).toBe("上次的说明");
  expect((await get("files/" + pending, cookie)).statusCode).toBe(404);
  expect((await get("files/" + id, admin)).statusCode).toBe(404);
  expect((await get("files/" + id)).statusCode).toBe(401);
  const { readAttachments } = await import("../files");
  const { text } = await readAttachments(app.library(member), [id], new AbortController().signal);
  expect(text).toContain("上次的说明");
  const upload = () =>
    app.inject({
      method: "POST",
      url: "/api/artifacts",
      headers: { ...headers, cookie },
      payload: { name: "修订稿.html", kind: "html", content: "a".repeat(90) },
    });
  const results = await Promise.all([upload(), upload()]);
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 413]);
  expect((await get("files", cookie)).json()[0]).toMatchObject({
    kind: "html",
    cloud: true,
    origin: "output",
  });
  expect((await get("storage", cookie)).json().files).toMatchObject([
    { origin: "upload", count: 1 },
    { origin: "output", bytes: 90, count: 1 },
  ]);
  expect(await app.library("owner").list()).toEqual([]);
  expect(await app.library("owner").remove(id)).toBe(false);
  expect(bucket.get("legacy/notes")).toEqual(source);
});
it("publishes only the sanitized avatar and updates the signed-in legacy account", async () => {
  const cookie = session(await post("login", { email, password }));
  const boundary = "avatar-boundary";
  const upload = (content: Buffer, auth = cookie) =>
    app.inject({
      method: "POST",
      url: "/api/profile/avatar",
      headers: {
        ...headers,
        cookie: auth,
        "content-type": "multipart/form-data; boundary=" + boundary,
      },
      payload: Buffer.concat([
        Buffer.from(
          "--" +
            boundary +
            '\r\nContent-Disposition: form-data; name="file"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\n',
        ),
        content,
        Buffer.from("\r\n--" + boundary + "--\r\n"),
      ]),
    });
  const file = readFileSync("public/media/emoji/panda.png");
  expect((await upload(file, "")).statusCode).toBe(401);
  expect((await upload(Buffer.from("<svg></svg>"))).statusCode).toBe(400);
  const result = await upload(file);
  expect(result.statusCode, result.body).toBe(200);
  const url = result.json().avatar;
  expect(url).toMatch(/^https:\/\/avatars\.example\.test\/avatars\/workbench\/[\w-]+\.webp$/);
  expect((await get("bootstrap", cookie)).json().actor.avatar).toBe(url);
  const key = new URL(url).pathname.slice(1);
  const saved = bucket.get(key)!;
  expect(saved.subarray(8, 12).toString()).toBe("WEBP");
  const { rows } = await connection.query(
    "SELECT user_id,bucket,kind,status FROM storage_files WHERE object_key=$1",
    [key],
  );
  expect(rows).toEqual([
    { user_id: "old-member", bucket: "avatars", kind: "avatar", status: "ready" },
  ]);
  expect((await get("files", cookie)).json()).toHaveLength(0);
});

it("keeps registration behind review, rotates single-use invitations and preserves existing logins", async () => {
  const adminCookie = session(await post("login", { email, password }));
  const put = (path: string, payload: object, cookie = adminCookie) =>
    app.inject({
      method: "PUT",
      url: "/api/admin/" + path,
      headers: { ...headers, cookie },
      payload,
    });
  const candidate = "applicant@example.test";
  const apply = (email: string, message = "试用模型对比") =>
    app.inject({
      method: "POST",
      url: "/api/waitlist",
      headers,
      payload: { email, fullName: "小陈", message },
    });
  site.email = {
    host: "example.test",
    port: 465,
    secure: true,
    user: "",
    pass: "",
    from: "owner@example.test",
  };
  const initial = await get("admin/registration", adminCookie);
  const updated = await put("registration", {
    mode: "waitlist",
    inviteHours: 56,
    revision: initial.json().revision,
    requireMessage: true,
  });
  expect(updated.statusCode, updated.body).toBe(200);
  expect(updated.json()).toMatchObject({ mode: "waitlist", enabled: false, inviteHours: 56 });
  expect(
    (await put("registration", { mode: "open", revision: initial.json().revision })).statusCode,
  ).toBe(409);
  expect((await get("bootstrap")).json()).toMatchObject({
    registration: false,
    directory: { mode: "waitlist", requireMessage: true },
  });
  const signUp = { email: candidate, name: "申请人", password, code: "000000" };
  expect((await post("code", { email: candidate })).statusCode).toBe(403);
  expect((await post("register", signUp)).statusCode).toBe(403);
  expect((await apply(candidate, "")).statusCode).toBe(400);
  expect((await apply(email)).statusCode).toBe(200);
  const before = mail.length;
  const response = await apply(candidate.toUpperCase());
  expect(response.statusCode, response.body).toBe(200);
  expect((await apply(candidate)).body).toBe(response.body);
  expect(mail).toHaveLength(before + 1);
  expect(mail.at(-1)).toContain("/admin/members");
  const list = async () => (await get("admin/waitlist", adminCookie)).json();
  const rows = await list();
  expect(rows).toHaveLength(1);
  const { id } = rows[0];
  expect(rows[0]).toMatchObject({ email: candidate, status: "pending" });
  expect((await put("waitlist", { id, action: "reject", note: "之后可以再申请" })).statusCode).toBe(
    200,
  );
  expect((await apply(candidate)).statusCode).toBe(200);
  expect((await list())[0]).toMatchObject({ status: "pending", note: null });
  const send = async () => {
    const result = await put("waitlist", { id, action: "invite" });
    expect(result.statusCode, result.body).toBe(200);
    expect(result.json().delivery).toBe("sent");
    expect(mail.at(-1)).toContain(result.json().url);
    expect(Date.parse(result.json().expiresAt) - Date.now()).toBeGreaterThan(55 * 3600000);
    return new URL(result.json().url).searchParams.get("invite")!;
  };
  const check = (t: string) => get("waitlist/invitations/" + t);
  const abandoned = await send();
  await connection.query(
    "UPDATE waitlist_invitations SET expires_at = now() - interval '2 seconds'",
  );
  expect((await check(abandoned)).statusCode).toBe(404);
  expect((await list())[0].status).toBe("expired");
  const revoked = await send();
  await put("waitlist", { id, action: "revoke" });
  expect((await check(revoked)).statusCode).toBe(404);
  const prior = await send(),
    invitation = await send();
  expect((await check(prior)).statusCode).toBe(404);
  expect((await check(invitation)).json()).toMatchObject({ email: candidate });
  expect((await post("code", { email: "another@example.test", invitation })).statusCode).toBe(403);
  expect((await post("code", { email: candidate, invitation })).statusCode).toBe(200);
  const code = mail.at(-1)!.match(/\d{6}/)![0];
  expect((await post("register", { ...signUp, invitation })).statusCode).toBe(400);
  const result = await post("register", { ...signUp, code, invitation });
  expect(result.statusCode, result.body).toBe(200);
  expect((await get("bootstrap", session(result))).json().actor.email).toBe(candidate);
  expect((await list())[0].status).toBe("registered");
  expect((await check(invitation)).statusCode).toBe(404);
  expect((await put("waitlist", { id, action: "invite" })).statusCode).toBe(409);
  expect((await put("registration", { mode: "closed" })).statusCode).toBe(200);
  expect((await post("code", { email: candidate })).statusCode).toBe(403);
  expect((await put("registration", { mode: "open" }, session(result))).statusCode).toBe(403);
  const signIn = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    headers: { ...headers, host: "site.example.test", origin: site.origin },
    remoteAddress: "192.0.2.18",
    payload: { email: candidate, password },
  });
  expect(signIn.statusCode, signIn.body).toBe(200);
  await put("registration", { mode: "waitlist" });
  delete site.email;
});

it("keeps verification and password recovery available for a legacy account in waitlist mode", async () => {
  const previous = site.email;
  const verify = site.verify;
  site.verify = true;
  site.email = {
    host: "smtp.example.test",
    port: 465,
    secure: true,
    user: "",
    pass: "",
    from: email,
  };
  const member = "unverified@example.test";
  const origin = "http://localhost:4826";
  const local = { ...headers, host: "localhost:4826", origin };
  const request = (url: string, payload?: Record<string, string>) =>
    app.inject({
      method: payload ? "POST" : "GET",
      url,
      // A real link opened from webmail is a cross-site navigation, not an API fetch.
      headers: payload
        ? local
        : { host: local.host, "sec-fetch-site": "cross-site", "sec-fetch-mode": "navigate" },
      payload,
      remoteAddress: "::1",
    });
  const findLink = () => {
    const url = new URL(mail.at(-1)!.match(/https?:\/\/[^\s]+/)![0]);
    expect(url.origin).toBe(origin);
    return url.pathname + url.search;
  };
  try {
    await connection.query(
      "INSERT INTO users(id,email,full_name,email_verified) VALUES ('unverified',$1,'未验证用户',false)",
      [member],
    );
    await connection.query(
      "INSERT INTO accounts(id,account_id,provider_id,user_id,password) VALUES ('unverified','unverified','credential','unverified',$1)",
      [await hashPassword(password)],
    );
    const pending = await request("/api/auth/login", { email: member, password });
    expect(pending.statusCode, pending.body).toBe(403);
    expect(mail.at(-1)).toContain("确认你的邮箱");
    const link = findLink();
    const fetchResponse = await app.inject({
      url: link,
      headers: { host: local.host, "sec-fetch-mode": "cors", "sec-fetch-site": "cross-site" },
    });
    expect(fetchResponse.statusCode).toBe(403);
    const confirm = await request(link);
    expect(confirm.headers.location).toBe(origin + "/login?verified=1");
    expect((await request("/api/auth/login", { email: member, password })).statusCode).toBe(200);
    const forgot = await request("/api/auth/forgot", { email: member });
    expect(forgot.statusCode).toBe(200);
    expect(mail.at(-1)).toContain("重置你的密码");
    const next = await request(findLink());
    const location = new URL(next.headers.location!);
    expect(location.origin + location.pathname).toBe(origin + "/reset");
    const token = location.searchParams.get("token")!;
    const replacement = randomUUID();
    expect((await request("/api/auth/reset", { token, newPassword: replacement })).statusCode).toBe(
      200,
    );
    expect(
      (await request("/api/auth/login", { email: member, password: replacement })).statusCode,
    ).toBe(200);
  } finally {
    site.verify = verify;
    site.email = previous;
  }
});
