import { ComparePicker } from "./ComparePicker";
import { Segments } from "@/components/ui/Controls";
import type { EvaluationName, Metric } from "../../../../shared/evaluations";
import { Graphic, type Scope } from "./Graphic";

export type CompareProps = {
  ids: string[];
  models: EvaluationName[];
  change: (ids: string[]) => void;
  scope: Scope;
  primary?: boolean;
};
export function Comparison({ models, ids, change, scope, primary }: CompareProps) {
  const add = ids.length < Math.min(models.length, 4);
  const slots = add ? [...ids, "none"] : ids;
  if (models.length < 2) return <div className="empty">还没有两个具备足够评测数据的型号。</div>;
  return (
    <>
      <div className="rank-models">
        {slots.map((_, index) => (
          <ComparePicker key={index} index={index} ids={ids} change={change} models={models} />
        ))}
      </div>
      <Graphic
        plot="radar"
        scope={scope}
        ids={ids}
        primary={primary}
        caption="按共同指标的百分位比较，越靠外越好。"
      />
    </>
  );
}

export type ScatterProps = {
  available: Metric[];
  axis: Metric;
  select: (m: Metric) => void;
  scope: Scope;
  primary?: boolean;
  pick?: (id: string) => void;
  comparable?: Set<string>;
};
export function Scatter({ available, axis, select, ...props }: ScatterProps) {
  const pairs: [Metric, string][] = [
    ["price", "智能 × 价格"],
    ["speed", "智能 × 速度"],
    ["latency", "智能 × 延迟"],
  ];
  const items = pairs.filter(([key]) => available.includes(key));
  if (!items.length) return <div className="empty">此版本暂无效率指标。</div>;
  return (
    <>
      <div className="rank-axes">
        <Segments label="效率前沿横轴" value={axis} items={items} onChange={select} />
        <span className="caption">{axis === "speed" ? "右上方更优" : "左上方更优"}</span>
      </div>
      <Graphic plot="scatter" metric={axis} {...props} />
    </>
  );
}
