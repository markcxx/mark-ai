import { useSettings } from "@/stores/settings";
import { calendarDay, localDate } from "@/lib/calendar";
import UsageLog from "./UsageLog";
import { useRuntime } from "@/stores/runtime";
import { useState } from "react";
import { BarChart3, Cpu, MessageSquareText, Wrench } from "lucide-react";
import { getModel } from "@/data/catalog";
import { ModelIcon } from "@/components/ui/Identity";
import { Segments } from "@/components/ui/Controls";
import { Jump, KpiGrid, PageActions, Section } from "@/components/studio/Elements";
import { activeReply, useChat } from "@/stores/chat";
import { openSettings } from "@/stores/studio";
import { visibleSteps } from "@/lib/progress";

type Metric = "turns" | "steps" | "tokens";
const metrics: Record<Metric, string> = { turns: "问答", steps: "调用", tokens: "Tokens" };
const dayLabel = (day: number) =>
  localDate(day * 86400000, "UTC", { month: "numeric", day: "numeric" });
const number = (value: number) => value.toLocaleString("zh-CN");

export function Usage() {
  const threads = useChat((s) => s.threads);
  const usage = useRuntime((s) => s.usage);
  const [now] = useState(Date.now);
  const [metric, setMetric] = useState<Metric>("turns");
  const [range, setRange] = useState<"7" | "14" | "30">("7");
  const [hover, setHover] = useState<number | null>(null);
  const run = useChat((s) => s.run);
  const zone = useSettings((s) => s.timezone);
  const today = calendarDay(now, zone);
  const metricTone = { turns: "blue", steps: "violet", tokens: "emerald" } as const;
  const days = Array.from({ length: Number(range) }, (_, i) => ({
    date: today - (Number(range) - 1 - i),
    requests: 0,
    turns: 0,
    steps: 0,
    tokens: 0,
  }));
  const models = new Map<string, number>();
  const findDay = (time: number) => days[calendarDay(time, zone) - days[0].date];
  const used = new Set<string>();
  for (const turn of threads.flatMap((t) => t.turns)) {
    const reply = activeReply(turn);
    const progress = run?.replyId === reply.id ? run : reply.stopped;
    const item = findDay(reply.time);
    if (!item) continue;

    const steps = visibleSteps(reply, progress).filter(
      (s) => s.askTool && s.consent !== "declined",
    ).length;
    item.turns++;
    item.steps += steps;

    models.set(
      reply.modelId,
      (models.get(reply.modelId) ?? 0) + { turns: 1, steps, tokens: 0 }[metric],
    );
  }
  for (const row of usage) {
    const day = findDay(row.time);
    if (!day) continue;
    day.requests++;
    used.add(row.model);
    day.tokens += row.input + row.output;
    if (metric === "tokens")
      models.set(row.model, (models.get(row.model) || 0) + row.input + row.output);
  }
  const total = (key: Metric) => days.reduce((sum, day) => sum + day[key], 0);
  const max = Math.max(...days.map((day) => day[metric]));
  const ranks = [...models].filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
  const activeDays = days.filter((d) => d.turns || d.requests).length;

  return (
    <>
      <PageActions actions={<Jump onClick={() => openSettings("stats")}>年度活跃日历</Jump>} />

      <KpiGrid
        items={[
          {
            label: "问答次数",
            value: number(total("turns")),
            sub: "近 " + range + " 天累计",
            icon: MessageSquareText,
            active: metric === "turns",
            onClick: () => setMetric("turns"),
          },
          {
            label: "技能调用",
            value: number(total("steps")),
            sub: "联网与技能执行",
            icon: Wrench,
            tone: "violet",
            active: metric === "steps",
            onClick: () => setMetric("steps"),
          },
          {
            label: "累计 Tokens",
            value: number(total("tokens")),
            sub: "上下文 + 生成总量",
            icon: Cpu,
            tone: "emerald",
            active: metric === "tokens",
            onClick: () => setMetric("tokens"),
          },
          {
            label: "活跃天数",
            value: activeDays + " / " + range + " 天",
            sub: used.size + " 个模型参与",
            icon: BarChart3,
            tone: "orange",
          },
        ]}
      />

      <Section
        title="每日趋势"
        tone={metricTone[metric]}
        className="usage-chart"
        icon={BarChart3}
        aside={
          <Segments
            label="统计范围"
            value={range}
            items={[
              ["7", "7 天"],
              ["14", "14 天"],
              ["30", "30 天"],
            ]}
            onChange={(v) => {
              setRange(v);
              setHover(null);
            }}
          />
        }
      >
        <div className="usage">
          <div className="row spread">
            <div className="usage-info">
              {hover !== null
                ? dayLabel(days[hover].date) +
                  " · " +
                  number(days[hover][metric]) +
                  " " +
                  metrics[metric]
                : "每日" + metrics[metric] + "（悬停查看单日明细）"}
            </div>
            <span className="caption latin">峰值 {number(max)}</span>
          </div>
          <div className="usage-bars">
            {days.map((day, i) => (
              <button
                data-date={day.date}
                key={i}
                aria-label={dayLabel(day.date) + " " + day[metric]}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onClick={() => setHover(i)}
              >
                <i style={{ height: (100 * day[metric]) / Math.max(1, max) + "%" }} />
                {(range === "7" ||
                  (range === "14" && i % 2 === 1) ||
                  (range === "30" && i % 5 === 4)) && <small>{dayLabel(day.date)}</small>}
              </button>
            ))}
          </div>
          <h3>按模型分布</h3>
          {ranks.map(([id, value]) => {
            const m = getModel(id);
            return (
              <div className="usage-rank row" key={id}>
                <ModelIcon id={id} size={17} />
                <span className="latin truncate">{m.name}</span>
                <div className="usage-track flex-one">
                  <i
                    style={{
                      width: (value / Math.max(total(metric), 1)) * 100 + "%",
                      background: m.color ?? "var(--studio-accent)",
                    }}
                  />
                </div>
                <span>{number(value)}</span>
              </div>
            );
          })}
          {!ranks.length && <div className="empty">这段时间没有记录</div>}
          <p className="caption">
            问答和技能按保留的对话版本统计。Token 包含模型上报的重试、翻译与标题用量。
          </p>
        </div>
      </Section>
      <UsageLog />
    </>
  );
}
