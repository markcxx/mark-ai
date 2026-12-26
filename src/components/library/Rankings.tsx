import { useMemo, useState, useEffect } from "react";
import {
  ArrowLeft,
  Boxes,
  ChartColumn,
  ChartScatter,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Radar,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { MobileMenu } from "@/components/shell/Header";
import { Hint, IconButton, Picker, Segments } from "@/components/ui/Controls";
import { useRemote } from "@/hooks/useRemote";
import { useMatch } from "@/hooks/useViewport";
import { ui } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { useRuntime } from "@/stores/runtime";
import { openAdmin } from "@/stores/studio";
import {
  indices,
  smallerIsBetter,
  unitFor,
  type Metric,
  type RankChart,
  type EvaluationInfo,
  type RankingPlot,
} from "../../../shared/evaluations";
import { PersonalPerformance } from "./PersonalPerformance";
import { ModelChoice } from "@/components/settings/ModelChoice";
import "@/styles/library.css";
import "./rankings.css";

function useChartStyle() {
  const theme = useSettings((s) => s.theme);
  const dark = useMatch("(prefers-color-scheme: dark)");
  return {
    dark: theme === "dark" || (theme === "system" && dark),
    narrow: useMatch("(max-width: 970px)"),
  };
}

function PublicCharts({ data }: { data: EvaluationInfo }) {
  const [plot, show] = useState<RankingPlot>("bars");
  const [metric, choose] = useState<Metric>(data.metrics[0]);
  const [vendor, group] = useState("");
  const [page, go] = useState(1);
  const [query, edit] = useState("");
  const [search, set] = useState("");
  const [selected, compare] = useState(() => {
    const distinct = data.models.filter(
      (m, i, all) => all.findIndex((n) => n.vendor === m.vendor) === i,
    );
    return [...new Set([...distinct, ...data.models])].slice(0, 3).map((m) => m.id);
  });
  function seeModel(id: string) {
    const others = selected.filter((cur) => cur !== id && cur !== "none");
    compare([id, ...others, ...(others.length < 2 ? ["none"] : [])].slice(0, 3));
    show("radar");
    go(1);
  }
  const { dark, narrow } = useChartStyle();
  useEffect(() => {
    // An initial debounce must not undo a quick click on the second page.
    if (query === search) return;
    const timer = setTimeout(() => {
      set(query);
      go(1);
    }, 240);
    return () => clearTimeout(timer);
  }, [query, search]);
  const url = new URLSearchParams({
    plot,
    metric,
    page: String(page),
    vendor,
    query: search,
    ids: selected.join(","),
  });
  if (dark) url.set("dark", "1");
  if (narrow) url.set("narrow", "1");
  const {
    data: chart,
    loading,
    error,
    reload,
  } = useRemote<RankChart>("public/rankings/chart?" + url);
  const names = useMemo(() => data.models.map((m) => ({ key: m.id, title: m.name })), [data]);
  const step = narrow ? 47 : 42;
  const tips =
    plot === "radar"
      ? "按各项指标的百分位对比，越靠外越好。仅展示共同指标。"
      : plot === "scatter"
        ? "越靠右上角，输出越快、综合智能越高。绿色虚线连接各速度区间内的领先型号。"
        : (smallerIsBetter(metric) ? "数值越低越快" : "数值越高越好") +
          "，单位为" +
          unitFor(metric) +
          "。筛选后保留总榜名次。点击型号加入对比。";
  return (
    <>
      <div className="rank-options row spread">
        <Segments
          label="图表视图"
          items={[
            [
              "bars",
              <span className="row">
                <ChartColumn size={15} />
                排名
              </span>,
            ],
            [
              "radar",
              <span className="row">
                <Radar size={15} />
                对比
              </span>,
            ],
            [
              "scatter",
              <span className="row">
                <ChartScatter size={15} />
                分布
              </span>,
            ],
          ]}
          value={plot}
          onChange={(p) => {
            show(p);
            go(1);
          }}
        />
        <span className="rank-date caption">
          指数 v{data.version} · {new Date(data.date).toLocaleDateString("zh-CN")} 更新
        </span>
      </div>
      {plot === "radar" ? (
        <div className="rank-models">
          {selected.map((value, i) => (
            <ModelChoice
              key={i}
              label={"对比模型 " + (i + 1)}
              value={value}
              filter={() => false}
              recommend={[
                ...names.filter((m) => m.key === value || !selected.includes(m.key)),
                ...(i === 2 ? [{ key: "none", title: "不添加第三个型号" }] : []),
              ]}
              change={(id) => compare(selected.map((cur, j) => (i === j ? id : cur)))}
            />
          ))}
        </div>
      ) : (
        <div className="rank-filters row">
          {plot === "bars" && (
            <Picker
              label="评测指标"
              value={metric}
              items={data.metrics.map((m) => [m, indices[m]])}
              onChange={(m) => {
                choose(m);
                go(1);
              }}
            />
          )}
          <Picker
            label="开发者"
            value={vendor || "all"}
            items={[["all", "全部开发者"], ...data.vendors.map((name) => [name, name] as const)]}
            onChange={(name) => {
              group(name === "all" ? "" : name);
              go(1);
            }}
          />
          <label className="field row">
            <Search size={15} />
            <input
              aria-label="筛选评测模型"
              placeholder="搜索模型名称"
              value={query}
              maxLength={100}
              onChange={(e) => edit(e.target.value)}
            />
            {query && <IconButton label="清空筛选" size={14} icon={X} onClick={() => edit("")} />}
          </label>
        </div>
      )}
      <div className="rank-figure">
        <header>
          <h2>
            {plot === "bars" ? indices[metric] : plot === "radar" ? "能力对比" : "智能与速度"}
            {chart && (
              <small>
                {chart.total} {plot === "radar" ? "项指标" : "个型号"}
              </small>
            )}
          </h2>
          <p className="caption">{tips}</p>
        </header>
        {error ? (
          <div className="empty">
            {error}
            <button className="btn" onClick={reload}>
              重试
            </button>
          </div>
        ) : chart?.image ? (
          <div className="rank-interactive">
            <img
              className="evaluation-chart"
              aria-busy={loading}
              alt={chart.summary}
              src={chart.image}
            />
            {!!chart.matches && plot === "bars" && (
              <div
                className="rank-actions"
                style={{ bottom: (100 * 34) / (chart.matches.length * step + 34) + "%" }}
              >
                {chart.matches.map((m) =>
                  names.some((n) => n.key === m.id) ? (
                    <Hint key={m.id} label={m.name + " · 加入对比"}>
                      <button
                        disabled={loading}
                        aria-label={"对比 " + m.name}
                        onClick={() => seeModel(m.id)}
                      />
                    </Hint>
                  ) : (
                    <span key={m.id} />
                  ),
                )}
              </div>
            )}
          </div>
        ) : loading ? (
          <Loading />
        ) : (
          <div className="empty">{chart?.summary}</div>
        )}
        {plot === "scatter" && chart?.image && (
          <div className="caption rank-insight">{chart.summary}</div>
        )}
        <footer className="rank-foot row spread">
          <a className="row" href="https://artificialanalysis.ai/" target="_blank" rel="noreferrer">
            Source: Artificial Analysis <ExternalLink size={12} />
          </a>
          {plot === "bars" && chart && chart.pages > 1 && (
            <div className="row">
              <IconButton
                label="上一页"
                icon={ChevronLeft}
                disabled={loading || chart.page === 1}
                onClick={() => go(chart.page - 1)}
              />
              <span>
                {chart.page} / {chart.pages}
              </span>
              <IconButton
                label="下一页"
                icon={ChevronRight}
                disabled={loading || chart.page === chart.pages}
                onClick={() => go(chart.page + 1)}
              />
            </div>
          )}
        </footer>
      </div>
      <p className="caption rank-note">
        公开评测涵盖 {data.count}{" "}
        个有测量数据的型号，包含不同推理档位和版本。已开放的模型请查看模型库。
      </p>
    </>
  );
}

function Loading() {
  return (
    <div className="rank-loading" role="status" aria-label="正在加载评测">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} style={{ width: 100 - i * 6 + "%" }} />
      ))}
    </div>
  );
}

function Benchmark() {
  const { data, loading, error, reload } = useRemote<EvaluationInfo>("public/rankings");
  const admin = useRuntime((s) => s.admin);
  if (loading) return <Loading />;
  if (error)
    return (
      <div className="empty">
        {error}
        <button className="btn" onClick={reload}>
          <RefreshCw size={13} />
          重新加载
        </button>
      </div>
    );
  if (!data?.count)
    return (
      <div className="empty">
        暂未同步模型评测。
        {admin && (
          <button className="btn" onClick={() => openAdmin("facilities")}>
            前往系统服务
          </button>
        )}
      </div>
    );
  return <PublicCharts data={data} />;
}

export default function Rankings() {
  const [personal, toggle] = useState(false);
  return (
    <div className="library ranking">
      <header className="topbar">
        <MobileMenu />
        <IconButton label="返回当前对话" icon={ArrowLeft} onClick={() => ui.navigate("chats")} />
        <h1 className="library-title">模型排名</h1>
        <div className="top-actions">
          <button className="btn sm" onClick={() => ui.navigate("models")}>
            <Boxes size={15} />
            模型库
          </button>
        </div>
      </header>
      <div className="library-scroll">
        <div className="library-body">
          <div className="rank-tabs row">
            <button aria-pressed={!personal} onClick={() => toggle(false)}>
              公开评测
            </button>
            <button aria-pressed={personal} onClick={() => toggle(true)}>
              我的实测
            </button>
          </div>
          {personal ? <PersonalPerformance /> : <Benchmark />}
        </div>
      </div>
    </div>
  );
}
