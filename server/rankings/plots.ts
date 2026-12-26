import type { RankChart } from "../../shared/evaluations";
import type { Snapshot } from "./catalog";
import { empty, type Query } from "./figure";
import { ranked } from "./rank";
import { leaderboard, leaders, vendors, share, histogram } from "./overview";
import { radar, scatter } from "./comparison";
import { matrix, grouped } from "./domains";
export { options } from "./figure";

export function renderChart({ models }: Snapshot, q: Query): RankChart {
  switch (q.plot) {
    case "bars":
    case "list":
      return leaderboard(models, q);
    case "leaders":
      return leaders(models, q);
    case "radar":
      return radar(models, q);
    case "scatter":
      return scatter(models, q);
    case "matrix":
      return matrix(models, q);
    case "grouped":
      return grouped(models, q);
    default: {
      const rows = ranked(models, "intelligence", q);
      if (!rows.length) return empty("当前筛选条件下还没有综合智能评测。");
      if (q.plot === "vendors") return vendors(rows, q);
      if (q.plot === "share") return share(rows, q);
      return histogram(rows, q);
    }
  }
}
