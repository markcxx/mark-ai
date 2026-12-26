import { createServerApp } from "./runtime";
import { registerStatic } from "./static";
async function main() {
  const host = process.env.HOST || "127.0.0.1";
  const app = await createServerApp(process.env);
  try {
    await registerStatic(app);
    const address = await app.listen({ host, port: Number(process.env.PORT || 3000) });
    console.log("MarkAI " + address);
    for (const signal of ["SIGINT", "SIGTERM"] as const)
      process.once(signal, async () => {
        await app.close();
      });
  } catch (error) {
    await app.close();
    throw error;
  }
}
main().catch((error) => {
  const message =
    error?.code === "EADDRINUSE" ? "端口已占用" : "请检查前端构建、站点环境与数据库迁移";
  console.error("MarkAI 启动失败，" + message);
  process.exitCode = 1;
});
