import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { settings, events } from "./storage/schema";
import type { Database } from "./storage/postgres";

export let db: Database;
let rootKey: Buffer;
type Row = typeof settings.$inferSelect;
type Setting = { revision: number; value: unknown };
const snapshot = new Map<string, Setting>();
let checkedAt = 0;
let refreshing: Promise<void> | undefined;

// Separate keys for the provider vault and signed image links. The existing
// deployment secret is not written to the database or the application image.
export function serviceKey(purpose: "configuration" | "web-images") {
  return Buffer.from(hkdfSync("sha256", rootKey, "MarkAI/workbench/v1", purpose, 32));
}

function seal(name: string, value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", serviceKey("configuration"), iv);
  cipher.setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

function open(row: Row) {
  const bytes = Buffer.from(row.payload, "base64");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    serviceKey("configuration"),
    bytes.subarray(0, 12),
  );
  cipher.setAAD(Buffer.from(row.name));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8"),
  ) as unknown;
}

export function config<T>(name: string, fallback: T): T {
  const entry = snapshot.get(name);
  return structuredClone(entry ? (entry.value as T) : fallback);
}
export function revision(name: string) {
  return snapshot.get(name)?.revision ?? 0;
}

function accept(rows: Row[]) {
  const updates = rows
    .filter((r) => r.revision > revision(r.name))
    .map((r) => [r.name, { revision: r.revision, value: open(r) }] as const);
  for (const [name, entry] of updates) snapshot.set(name, entry);
}
async function reload(conn: Database) {
  const current = await conn
    .select({ name: settings.name, revision: settings.revision })
    .from(settings);
  const names = current.filter((s) => s.revision > revision(s.name)).map((s) => s.name);
  if (names.length) accept(await conn.select().from(settings).where(inArray(settings.name, names)));
  checkedAt = Date.now();
}
export async function initializeDatabase(pg: Database, secret: string) {
  if (Buffer.byteLength(secret) < 32) throw Error("AUTH_SECRET 至少需要 32 字节");
  db = pg;
  rootKey = Buffer.from(secret);
  snapshot.clear();
  await reload(pg);
}

// Cheap revision reads keep other processes coherent without reading the
// encrypted provider registry or evaluation snapshot for every token/request.
export async function refreshConfig() {
  if (Date.now() - checkedAt < 5000) return;
  refreshing ??= reload(db).finally(() => {
    refreshing = undefined;
  });
  return refreshing;
}

type Setter = (name: string, value: unknown) => void;
export async function editConfig(edit: (set: Setter, tx: Database) => void | Promise<void>) {
  const changed = await db.transaction(async (tx) => {
    await tx.execute(
      sql.raw("SELECT pg_advisory_xact_lock(hashtext('markai_workbench.settings'))"),
    );
    await reload(tx);
    const pending = new Map<string, unknown>();
    await edit((name, value) => {
      pending.set(name, value);
    }, tx);
    if (!pending.size) return [];
    const rows = Array.from(pending, ([name, value]) => ({ name, payload: seal(name, value) }));
    return tx
      .insert(settings)
      .values(rows)
      .onConflictDoUpdate({
        target: settings.name,
        set: {
          payload: sql.raw("excluded.payload"),
          revision: sql.raw('"settings"."revision" + 1'),
        },
      })
      .returning();
  });
  // Never publish an uncommitted or rolled back edit to other requests.
  accept(changed);
}
export function saveConfig(name: string, value: unknown) {
  return editConfig((set) => set(name, value));
}

export async function audit(
  user: string,
  action: string,
  description: string,
  conn: Database = db,
) {
  await conn.insert(events).values({
    id: randomUUID(),
    user,
    action: action.slice(0, 80),
    description: description.slice(0, 256),
    time: Date.now(),
  });
}
