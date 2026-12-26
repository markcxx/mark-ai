import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LayoutGrid, ChartColumn, ChartScatter, ListOrdered, Radar, Search, X } from "lucide-react";
import { IconButton, Picker, Segments, Toggle } from "@/components/ui/Controls";
import {
  capabilityAxes,
  indexAxes,
  efficiencyAxes,
  indices,
  metricHint,
  type Metric,
  type EvaluationInfo,
} from "../../../../shared/evaluations";
import { Graphic } from "./Graphic";
import { RankIcon } from "./ComparePicker";
import { Comparison, Scatter } from "./Comparison";

const metrics = {
  overview: [...indexAxes, ...capabilityAxes, ...efficiencyAxes],
  intelligence: indexAxes,
  domains: capabilityAxes,
  efficiency: efficiencyAxes,
};
type Section = keyof typeof metrics;
type Props = { data: EvaluationInfo; section: Section; dark: boolean };
type View = "bars" | "radar" | "scatter";

function initialModels(data: EvaluationInfo) {
  const byVendor = data.models.filter(
    (m, i, all) => all.findIndex((n) => n.vendor === m.vendor) === i,
  );
  return [...new Set([...byVendor, ...data.models])].slice(0, 3).map((m) => m.id);
}
export function Benchmark({ data, section, dark }: Props) {
  const [query, edit] = useState("");
  const [search, set] = useState("");
  const [vendor, group] = useState("");
  const [merge, combine] = useState(true);
  const [limit, changeLimit] = useState(data.count < 20 ? "10" : "20");
  const [ids, change] = useState(() => initialModels(data));
  const [axis, select] = useState<Metric>(() =>
    data.metrics.includes("price") ? "price" : data.metrics.includes("speed") ? "speed" : "latency",
  );
  const comparable = useMemo(() => new Set(data.models.map((m) => m.id)), [data]);
  const [settings, configure] = useState<{
    tab: Section;
    view: View;
    page: number;
    metric?: Metric;
  }>({ tab: section, view: "bars", page: 1 });
  const main = useRef<HTMLElement>(null);
  const choices = metrics[section].filter((m) => data.metrics.includes(m));
  const current =
    settings.tab === section ? settings : { tab: section, view: "bars" as const, page: 1 };
  const { view, page } = current;
  const metric = current.metric ?? choices[0];
  const go = (page: number) => configure({ ...current, page });
  function setFilter<T>(fn: (next: T) => void) {
    return (next: T) => {
      fn(next);
      configure({ ...current, view: "bars", page: 1 });
    };
  }
  useEffect(() => {
    // Typing and reverting inside the delay must leave pagination unchanged.
    if (query === search) return;
    const timer = setTimeout(() => {
      set(query);
      configure((prev) => ({ ...prev, page: 1, view: "bars" }));
    }, 240);
    return () => clearTimeout(timer);
  }, [query, search]);
  function pick(id: string) {
    change(
      [id, ...ids.filter((other) => id !== other)].slice(0, Math.min(4, Math.max(3, ids.length))),
    );
    configure({ ...current, view: "radar" });
    requestAnimationFrame(() => main.current?.scrollIntoView({ block: "nearest" }));
  }
  const scope = { query: search, vendor, merge, dark, limit };
  const linked = { scope, comparable, pick };
  const compare = { ids, models: data.models, scope, change };
  const scatter = { ...linked, axis, select, available: data.metrics };
  const overview = section === "overview";
  const professional = section === "domains";
  const hasDomains = capabilityAxes.some((k) => data.metrics.includes(k));
  const hasScatter = data.metrics.some((k) => k === "price" || k === "speed" || k === "latency");
  const hasCompare = comparable.size > 1;
  if (!choices.length)
    return <div className="empty">当前评测版本暂无这一类数据。可以切换到其他评测维度。</div>;
  const mainTitle = metric === "intelligence" ? "智能排行" : indices[metric] + "排行";
  const description =
    metric === "intelligence"
      ? "综合推理、知识、数学与编程等多项评测，得分越高越好。"
      : metricHint(metric);
  const displays: [View, ReactNode][] = [
    [
      "bars",
      <span className="row">
        <ChartColumn size={14} />
        排名
      </span>,
    ],
  ];
  if (hasCompare)
    displays.push([
      "radar",
      <span className="row">
        <Radar size={14} />
        对比
      </span>,
    ]);
  if (hasScatter)
    displays.push([
      "scatter",
      <span className="row">
        <ChartScatter size={14} />
        分布
      </span>,
    ]);
  return (
    <>
      <div className="rank-filters rank-panel">
        <label className="field row">
          <Search size={15} />
          <input
            aria-label="筛选评测模型"
            placeholder="搜索模型或厂商"
            maxLength={100}
            value={query}
            onChange={(e) => edit(e.target.value)}
          />
          {query && <IconButton label="清空筛选" size={14} icon={X} onClick={() => edit("")} />}
        </label>
        <Picker
          label="开发者"
          icon={(v) => (v === "all" ? <LayoutGrid size={15} /> : <RankIcon vendor={v} size={16} />)}
          value={vendor || "all"}
          items={[["all", "全部厂商"], ...data.vendors.map((v) => [v, v] as const)]}
          onChange={(name) => setFilter(group)(name === "all" ? "" : name)}
        />
        <Segments
          label="每页显示"
          items={[
            ["10", "Top 10"],
            ["20", "Top 20"],
            ["30", "Top 30"],
          ]}
          value={limit}
          onChange={setFilter(changeLimit)}
        />
        <label className="row rank-merge">
          合并推理档位
          <Toggle label="合并推理档位" value={merge} onChange={setFilter(combine)} />
        </label>
        {(query || vendor || !merge) && (
          <button
            className="rank-reset"
            onClick={() => {
              edit("");
              set("");
              group("");
              combine(true);
              configure({ ...current, page: 1, view: "bars" });
            }}
          >
            重置
          </button>
        )}
      </div>
      {overview && (
        <section aria-label="领先指标" className="rank-panel rank-highlights">
          <Graphic plot="leaders" {...linked} />
        </section>
      )}
      <section ref={main} className="rank-panel rank-primary">
        <div className="rank-panel-heading">
          <div>
            <h2>
              {view === "bars" ? mainTitle : view === "scatter" ? "智能与效率前沿" : "多维能力对比"}
            </h2>
            <p>
              {view === "bars"
                ? description
                : view === "scatter"
                  ? "每个点代表一个模型，连线标出兼顾两项指标的领先型号。"
                  : "选择 2 至 4 个型号，跨厂商对照同一组指标。"}
            </p>
          </div>
          <div className="rank-view row">
            {view === "bars" && choices.length > 1 && (
              <Picker
                label="评测指标"
                value={metric}
                items={choices.map((m) => [m, indices[m]])}
                onChange={(metric) => configure({ ...current, page: 1, metric })}
              />
            )}
            <Segments
              label="图表视图"
              items={displays}
              value={view}
              onChange={(v) => configure({ ...current, view: v })}
            />
          </div>
        </div>
        {view === "radar" ? (
          <Comparison {...compare} primary />
        ) : view === "scatter" ? (
          <Scatter {...scatter} primary />
        ) : (
          <MainRanking page={page} go={go} metric={metric} {...linked} />
        )}
      </section>
      {overview && (
        <div className="rank-group three">
          <Panel
            title="厂商最强模型"
            note={"各家厂商在智能指数 v" + data.version + " 中的最佳成绩"}
          >
            <Graphic plot="vendors" {...linked} />
          </Panel>
          <Panel title="头部厂商占比" note="综合智能前 50 名的厂商构成">
            <Graphic plot="share" scope={scope} />
          </Panel>
          <Panel title="智能分数分布" note="每 5 分一档，横轴为各档起始分">
            <Graphic plot="histogram" scope={scope} />
          </Panel>
        </div>
      )}
      {section === "intelligence" && (
        <>
          <Panel
            title="头部模型指数对比"
            note="按综合智能排名，比较前 10 个型号的可用指数。缺测项留空。"
          >
            <Graphic plot="grouped" {...linked} />
          </Panel>
          <div className="rank-group two">
            <Panel title="厂商最强模型" note="各厂商得分最高的型号">
              <Graphic plot="vendors" {...linked} />
            </Panel>
            <Panel title="智能分数分布" note="按 5 分一档统计">
              <Graphic plot="histogram" scope={scope} />
            </Panel>
          </div>
        </>
      )}
      {professional && hasDomains && <DomainMatrix {...linked} metric={metric} />}
      <div className="rank-group two">
        {hasScatter && view !== "scatter" && (
          <Panel title="智能与效率前沿" note="点的颜色对应厂商，连线标出兼顾两项指标的领先型号。">
            <Scatter {...scatter} />
          </Panel>
        )}
        {section === "efficiency" && (
          <Panel
            title="响应与吞吐"
            note={metric === "speed" ? metricHint("latency") : metricHint("speed")}
          >
            <Graphic plot="list" {...linked} metric={metric === "speed" ? "latency" : "speed"} />
          </Panel>
        )}
        {section !== "efficiency" && hasCompare && view !== "radar" && (
          <Panel title="多维能力雷达" note="选择最多 4 个模型，比较共同测得的指标。">
            <Comparison {...compare} />
          </Panel>
        )}
      </div>
      {overview && hasDomains && <DomainMatrix {...linked} metric="intelligence" />}
    </>
  );
}

function MainRanking(props: Omit<Parameters<typeof Graphic>[0], "plot">) {
  const [list, toggle] = useState(false);
  return (
    <Graphic
      plot={list ? "list" : "bars"}
      primary
      {...props}
      caption={
        <>
          <button className="row" onClick={() => toggle(!list)}>
            {list ? <ChartColumn size={14} /> : <ListOrdered size={14} />}
            {list ? "柱状图" : "条形图"}
          </button>
          <span>点击图表中的型号加入对比</span>
        </>
      }
    />
  );
}
function DomainMatrix(props: Omit<Parameters<typeof Graphic>[0], "plot">) {
  return (
    <Panel
      title="专业能力矩阵"
      note="颜色越深，得分越高。星号标出每个模型的最强领域，短横线代表缺测。"
    >
      <Graphic plot="matrix" {...props} />
    </Panel>
  );
}
function Panel({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="rank-panel">
      <header className="rank-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{note}</p>
        </div>
      </header>
      {children}
    </section>
  );
}
