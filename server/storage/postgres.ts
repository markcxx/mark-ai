import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

export type Database = PgDatabase<PgQueryResultHKT>;

export function connectPostgres(connection: string) {
  const target = new URL(connection);
  if (!["postgres:", "postgresql:"].includes(target.protocol)) throw Error("请检查 DATABASE_URL");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  const tls =
    !local || ["require", "verify-full"].includes(target.searchParams.get("sslmode") || "");
  target.searchParams.delete("sslmode");
  const pool = new Pool({
    connectionString: target.href,
    ssl: tls ? { rejectUnauthorized: true } : false,
    max: 8,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 12000,
    application_name: "markai-workbench",
  });
  pool.on("error", () => console.error("数据库连接中断，将在下次查询时重新连接"));
  return { pg: drizzle(pool), close: () => pool.end() };
}

// Called explicitly by the deploy step. Booting an app worker never runs DDL.
export async function migrate(pg: Database) {
  const script = await readFile(
    new URL("./migrations/0001_workbench.sql", import.meta.url),
    "utf8",
  );
  await pg.transaction(async (tx) => {
    await tx.execute(
      sql.raw("SELECT pg_advisory_xact_lock(hashtext('markai_workbench.migrations'))"),
    );
    for (const statement of script.split(/;\s*(?:\n|$)/)) {
      if (statement.trim()) await tx.execute(sql.raw(statement));
    }
  });
}
