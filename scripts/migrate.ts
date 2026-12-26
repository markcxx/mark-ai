import { connectPostgres, migrate } from "../server/storage/postgres";
import { accountSettings } from "../server/environment";
import { initializeDatabase } from "../server/db";

async function main() {
  const site = accountSettings(process.env);
  const { pg, close } = connectPostgres(process.env.DATABASE_URL!);
  try {
    await migrate(pg);
    await initializeDatabase(pg, site.secret);
    console.log("工作台数据表与配置可用。");
  } finally {
    await close();
  }
}
main().catch(() => {
  console.error("数据库检查失败。请检查原站账号表、数据库权限和 AUTH_SECRET。");
  process.exitCode = 1;
});
