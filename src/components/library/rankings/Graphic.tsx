import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Hint, IconButton } from "@/components/ui/Controls";
import { useRemote } from "@/hooks/useRemote";
import type { Metric, RankChart, RankingPlot } from "../../../../shared/evaluations";

export function Source() {
  return (
    <a
      className="row rank-source"
      href="https://artificialanalysis.ai/"
      target="_blank"
      rel="noreferrer"
    >
      Source: Artificial Analysis <ExternalLink size={12} />
    </a>
  );
}
export function Loading() {
  return (
    <div className="rank-loading" role="status" aria-label="正在加载评测">
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ height: 93 - i * 5 + "%" }} />
      ))}
    </div>
  );
}
export type Scope = { query: string; vendor: string; merge: boolean; dark: boolean; limit: string };
type Options = {
  plot: RankingPlot;
  scope: Scope;
  metric?: Metric;
  ids?: string[];
  page?: number;
  go?: (page: number) => void;
  pick?: (id: string) => void;
  comparable?: Set<string>;
  caption?: ReactNode;
  primary?: boolean;
};

export function Graphic(props: Options) {
  const host = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0);
  useEffect(() => {
    const el = host.current!;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => resize(Math.min(1440, Math.max(240, Math.floor(el.clientWidth))));
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 180);
    });
    // Start charts just ahead of scrolling. Narrow screens don't need to request
    // every below-the-fold image for each search.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        visibility.disconnect();
        measure();
        observer.observe(el);
      },
      { rootMargin: "260px" },
    );
    visibility.observe(el);
    return () => {
      observer.disconnect();
      visibility.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return (
    <div ref={host} className={"rank-graphic rank-" + props.plot}>
      {width ? <Measured {...props} width={width} /> : <Loading />}
    </div>
  );
}

function Measured({
  plot,
  scope,
  metric,
  ids,
  page = 1,
  go,
  pick,
  comparable,
  caption,
  primary,
  width,
}: Options & { width: number }) {
  const { query, vendor, limit, merge, dark } = scope;
  const params = new URLSearchParams({ plot, width: String(width) });
  if (plot !== "radar") {
    params.set("merge", merge ? "1" : "0");
    if (vendor) params.set("vendor", vendor);
    if (query) params.set("query", query);
    if (metric) params.set("metric", metric);
    if (go || plot === "matrix") params.set("limit", limit);
    if (go) params.set("page", String(page));
  }
  if (ids) params.set("ids", ids.join(","));
  if (dark) params.set("dark", "1");
  const { data, loading, error, reload } = useRemote<RankChart>("public/rankings/chart?" + params);
  if (error)
    return (
      <div className="empty" role="alert">
        {error}
        <button className="btn" onClick={reload}>
          重试
        </button>
      </div>
    );
  if (!data) return <Loading />;
  if (!data.image)
    return (
      <div className="empty" role="status">
        {data.summary}
      </div>
    );
  const scrollable = (data.canvasWidth ?? width) > width + 1;
  const pageSize = Number(limit);
  return (
    <>
      <div
        key={plot + page + vendor + query + metric + merge}
        className="rank-pan"
        tabIndex={scrollable ? 0 : undefined}
        aria-label={scrollable ? "可左右滚动的图表" : undefined}
      >
        <div className="rank-image" style={{ minWidth: scrollable ? data.canvasWidth : undefined }}>
          <img
            className={primary ? "evaluation-chart" : "ranking-plot"}
            aria-busy={loading}
            alt={data.summary}
            src={data.image}
          />
          {data.targets?.map(({ id, name, x, y, w, h }, i) => {
            const enabled = pick && comparable?.has(id);
            const label = enabled ? (primary ? "对比 " : "加入对比 ") + name : name;
            return (
              <Hint label={enabled ? name + " · 加入对比" : name} key={id + i}>
                {enabled ? (
                  <button
                    disabled={loading}
                    aria-label={label}
                    className="rank-target"
                    style={bounds(x, y, w, h)}
                    onClick={() => pick(id)}
                  />
                ) : (
                  <span aria-hidden className="rank-target" style={bounds(x, y, w, h)} />
                )}
              </Hint>
            );
          })}
        </div>
      </div>
      {(go || caption || plot === "scatter") && (
        <footer className="rank-foot row spread">
          <div className="rank-reading flex-one">
            {caption}
            {plot === "scatter" && <span>{data.summary}</span>}
            {scrollable && <span className="rank-swipe">左右滑动查看更多</span>}
          </div>
          {go && (
            <div className="row rank-paging">
              <span aria-live="polite">
                显示 {(data.page - 1) * pageSize + 1}–{Math.min(data.page * pageSize, data.total)} /{" "}
                {data.total}
              </span>
              {data.pages > 1 && (
                <>
                  <IconButton
                    size={15}
                    label="上一页"
                    icon={ChevronLeft}
                    disabled={loading || data.page <= 1}
                    onClick={() => go(data.page - 1)}
                  />
                  <IconButton
                    size={15}
                    label="下一页"
                    icon={ChevronRight}
                    disabled={loading || data.page >= data.pages}
                    onClick={() => go(data.page + 1)}
                  />
                </>
              )}
            </div>
          )}
        </footer>
      )}
    </>
  );
}
function bounds(x: number, y: number, w: number, h: number) {
  return { left: 100 * x + "%", top: 100 * y + "%", width: 100 * w + "%", height: 100 * h + "%" };
}
