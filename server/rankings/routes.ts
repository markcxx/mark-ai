import type { FastifyInstance } from "fastify";
import { admin } from "../auth";
import { audit } from "../db";
import { ensure } from "../errors";
import { info, readRankings, update } from "./catalog";
import { options, renderChart } from "./plots";

export function registerRankings(app: FastifyInstance) {
  app.get("/api/public/rankings", async () => info(readRankings()));
  app.get(
    "/api/public/rankings/chart",
    { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } },
    async (req) => {
      const snapshot = readRankings();
      ensure(snapshot, "还没有可展示的评测，请联系管理员同步数据", 404);
      return renderChart(snapshot, options.parse(req.query));
    },
  );
  app.post(
    "/api/admin/rankings/refresh",
    { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (req) => {
      const user = admin(req);
      const data = info(await update());
      await audit(user.id, "同步模型评测", data.count + " 个型号");
      return data;
    },
  );
}
