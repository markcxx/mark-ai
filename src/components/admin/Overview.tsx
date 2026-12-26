import { useId, useState } from "react";
import { ArrowUpRight, ChevronRight, Plus, Server } from "lucide-react";
import { historyFor, measures, type Measure } from "@/data/operations";
import { dateLabel } from "@/lib/actions";
import { useRemote } from "@/hooks/useRemote";
import { LoadState } from "@/components/studio/LoadState";
import type { OverviewData } from "@/data/operations";
import { goTo, openAdmin } from "@/stores/studio";
import { selectProvider, useProviders } from "@/stores/providers";
import { useEvents } from "@/stores/events";
import { ProviderMark } from "@/components/ui/Identity";
import { Segments } from "@/components/ui/Controls";
import { BadgeText, Jump, PageActions } from "@/components/studio/Elements";
import { AuditList } from "./Audit";
const countLabel = new Intl.NumberFormat("zh-CN").format;

function Traffic({ stats }: { stats: OverviewData }) {
  const [range, set] = useState("14");
  const [metric, choose] = useState<Measure>("requests");
  const [focus, highlight] = useState<number | null>(null);
  const today = historyFor(stats, Number(range) * 2);
  const previous = today.slice(0, +range);
  const current = today.slice(+range);
  const max = Math.max(1, ...current.map((point) => point[metric]));
  const points = current.map(
    (p, i) => (500 + 1000 * i) / current.length + "," + (168 - (155 * p[metric]) / max),
  );
  const index = focus ?? current.length - 1;
  const selected = current[index];
  const unit = measures.find((m) => m.key === metric)!;
  const fill = useId();
  return (
    <>
      <div className="ops-heading row spread">
        <h2>站点概况</h2>
        <Segments
          label="统计周期"
          value={range}
          items={[
            ["7", "7 天"],
            ["14", "14 天"],
            ["30", "30 天"],
          ]}
          onChange={(v) => {
            highlight(null);
            set(v);
          }}
        />
      </div>
      <div className="ops-metrics">
        {measures.map(({ key, title }) => {
          const total = (period: typeof current) =>
            period.reduce((value, point) => value + point[key], 0);
          const value = total(current);
          const base = total(previous),
            delta = base ? 100 * (value / base - 1) : 0;
          return (
            <button key={key} aria-pressed={key === metric} onClick={() => choose(key)}>
              <span>{title}</span>
              <b>{countLabel(value)}</b>
              <small>
                环比{" "}
                <em data-positive={delta >= 0}>
                  {delta > 0 ? "+" : ""}
                  {base ? delta.toFixed(1) + "%" : value ? "新增" : "—"}
                </em>
              </small>
            </button>
          );
        })}
      </div>
      <div className="ops-trend">
        <div className="row spread">
          <span className="caption">
            {dateLabel(current[0].time)} 至 {dateLabel(current.at(-1)!.time)}
          </span>
          <span className="trend-reading">
            {dateLabel(selected.time)} · {unit.title}{" "}
            <b>
              {countLabel(selected[metric])}
              {unit.unit}
            </b>
          </span>
        </div>
        <div className="ops-graph">
          <svg viewBox="0 0 1000 178" aria-hidden preserveAspectRatio="none">
            <defs>
              <linearGradient id={fill} x1="0%" x2="0%" y1="0%" y2="100%">
                <stop offset="0%" stopColor="currentColor" stopOpacity=".14" />
                <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {[13, 65, 117, 168].map((y) => (
              <line
                key={y}
                x1="0"
                x2="1000"
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="4 4"
              />
            ))}
            <polygon
              points={
                500 / current.length +
                ",168 " +
                points.join(" ") +
                " " +
                (1000 - 500 / current.length) +
                ",168"
              }
              fill={"url(#" + fill + ")"}
            />
            <polyline
              points={points.join(" ")}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              stroke="currentColor"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            className="ops-track"
            role="slider"
            aria-label={unit.title + "每日数据"}
            aria-valuemin={1}
            aria-valuemax={current.length}
            aria-valuenow={index + 1}
            aria-valuetext={dateLabel(selected.time) + " " + selected[metric] + unit.unit}
            tabIndex={0}
            onKeyDown={(e) => {
              if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
              e.preventDefault();
              highlight(
                e.key === "End"
                  ? current.length - 1
                  : e.key === "Home"
                    ? 0
                    : Math.min(
                        current.length - 1,
                        Math.max(0, index + (e.key === "ArrowRight" ? 1 : -1)),
                      ),
              );
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              highlight(
                Math.max(
                  0,
                  Math.min(
                    current.length - 1,
                    Math.floor(((e.clientX - rect.left) * current.length) / rect.width),
                  ),
                ),
              );
            }}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              highlight(
                Math.min(
                  current.length - 1,
                  Math.max(0, Math.floor(((e.clientX - rect.left) * current.length) / rect.width)),
                ),
              );
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") highlight(null);
            }}
          >
            <div
              className="ops-guide"
              style={{ left: ((index + 0.5) * 100) / current.length + "%" }}
            >
              <span style={{ top: ((168 - (155 * selected[metric]) / max) * 100) / 178 + "%" }} />
            </div>
          </div>
        </div>
        <div className="row ops-axis">
          {current.map(({ time }, i) => (
            <span key={time}>
              {i % Math.ceil(current.length / 7) === 0
                ? new Date(time).toLocaleString("zh-CN", { month: "numeric", day: "numeric" })
                : ""}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
function Health({ members }: { members: number }) {
  const providers = useProviders((s) => s.channels).filter((p) => p.enabled);
  const active = providers.filter((p) => p.latency);
  const unchecked = providers.filter((p) => !p.latency);

  const models = useProviders((s) => s.providers.reduce((n, g) => n + g.models.length, 0));
  const list = [...unchecked, ...active.toSorted((a, b) => b.latency! - a.latency!)].slice(0, 4);
  return (
    <div className="ops-health">
      <div className="ops-heading row spread">
        <h2>服务状态</h2>
        <Jump onClick={() => openAdmin("providers")}>管理提供商</Jump>
      </div>
      <div className="ops-summary-links">
        <button onClick={() => openAdmin("providers")}>
          启用的渠道<strong>{providers.length}</strong>
          <ArrowUpRight />
        </button>
        <button onClick={() => openAdmin("catalog")}>
          已发布模型<strong>{models}</strong>
          <ArrowUpRight />
        </button>
        <button onClick={() => openAdmin("members")}>
          正常用户<strong>{members}</strong>
          <ArrowUpRight />
        </button>
      </div>
      <div className="row spread">
        <h3>模型列表接口</h3>
        <BadgeText tone={unchecked.length ? "warning" : "success"}>
          {active.length} / {providers.length} 可读取
        </BadgeText>
      </div>
      {list.map((p) => (
        <button
          key={p.id}
          className="ops-link row"
          onClick={() => {
            selectProvider(p.id);
            openAdmin("providers");
          }}
        >
          <ProviderMark logo={p.logo} color={p.color} size={18} />
          <span className="flex-one truncate latin">{p.name}</span>
          <span className="caption">
            {p.latency ? p.latency + " ms" : p.connection?.ok === false ? "读取失败" : "待检测"}
          </span>
          <ChevronRight size={13} />
        </button>
      ))}
    </div>
  );
}
export function Overview() {
  const events = useEvents();
  const stats = useRemote<OverviewData>("admin/overview");
  const providers = useProviders((s) => s.channels);
  if (!stats.data || stats.error) return <LoadState {...stats} />;
  const activeProviders = providers.filter((p) => p.enabled).length;
  return (
    <>
      <PageActions
        badge={
          <BadgeText tone="success">
            {activeProviders} / {providers.length} 渠道已启用
          </BadgeText>
        }
        actions={
          <>
            <button
              className="btn sm"
              onClick={() => goTo({ scope: "admin", page: "providers", target: "new" })}
            >
              <Plus size={14} />
              新增渠道
            </button>
            <button className="btn primary sm" onClick={() => openAdmin("providers")}>
              <Server size={14} />
              渠道配置
            </button>
          </>
        }
      />
      <div className="ops-dashboard">
        <section>
          <Traffic stats={stats.data} />
        </section>
        <Health members={stats.data.users} />
      </div>
      <div className="ops-heading row spread">
        <h2>最近操作</h2>
        <Jump onClick={() => openAdmin("events")}>全部日志</Jump>
      </div>
      {!events.data || events.error ? (
        <LoadState {...events} />
      ) : events.data.length ? (
        <AuditList items={events.data.slice(0, 5)} />
      ) : (
        <p className="studio-note">暂无操作记录</p>
      )}
    </>
  );
}
