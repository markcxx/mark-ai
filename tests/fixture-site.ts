import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { hashPassword } from "better-auth/crypto";
import { initializeDatabase } from "../server/db";
import { migrate } from "../server/storage/postgres";
import type { AccountEmail } from "../server/identity/email-template";
import { createDirectory } from "../server/identity/directory";
import { users, accounts } from "../server/identity/schema";
import type { AccountConfig } from "../server/identity/config";
import { cloudArchive } from "../server/storage/cloud";
import type { Objects } from "../server/storage/r2";

// Every run owns its PostgreSQL engine, account directory and object store in RAM.
// This module and the browser fixtures are excluded from the release image.
export async function fixtureSite() {
  const engine = new PGlite();
  const pg = drizzle(engine);
  await engine.exec(readFileSync("server/identity/accounts.test.sql", "utf8"));
  await migrate(pg);
  const site: AccountConfig = {
    origin: "http://localhost",
    secret: randomUUID(),
    administrators: [],
    verify: false,
    ttl: 48,
    social: {},
    mode: "waitlist",
    email: {
      host: "smtp.example.test",
      secure: true,
      port: 465,
      from: "markai@example.test",
      user: "",
      pass: "",
    },
  };
  await initializeDatabase(pg, site.secret);
  const inbox = new Map<string, AccountEmail>();
  const directory = createDirectory(site, pg, async (to, message) => {
    inbox.set(to, message);
  });
  const data = new Map<string, Buffer>();
  const objects: Objects = {
    async get(key) {
      const value = data.get(key);
      if (!value) throw Error("missing");
      return value;
    },
    async put(key, _mime, body) {
      data.set(key, body);
    },
    async remove(key) {
      data.delete(key);
    },
  };
  const archive = cloudArchive(
    pg,
    {
      bucket: "private",
      region: "auto",
      accessKeyId: "e2e",
      secretAccessKey: "e2e",
      endpoint: "https://storage.example.test",
      maxFile: 32 * 1024 * 1024,
      maxTotal: 500 * 1024 * 1024,
      maxAvatar: 5 * 1024 * 1024,
      avatars: { bucket: "avatars", base: "https://avatars.example.test" },
    },
    objects,
    objects,
  );
  const password = randomUUID(),
    hash = await hashPassword(password);
  async function provision(name: string, owner = false, id: string = randomUUID()) {
    const email = id + "@example.test";
    if (owner) site.administrators.push(email);
    await pg
      .insert(users)
      .values({ id, email, emailVerified: true, fullName: name, profileCompleted: true });
    await pg.insert(accounts).values({
      id: randomUUID(),
      accountId: id,
      userId: id,
      providerId: "credential",
      password: hash,
    });
    return { email, password };
  }
  return { pg, site, directory, archive, provision, objects, inbox, close: () => engine.close() };
}
