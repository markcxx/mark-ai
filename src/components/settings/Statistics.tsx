import { useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Clock3,
  Copy,
  Download,
  Expand,
  MessageSquare,
  MessagesSquare,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { useRuntime } from "@/stores/runtime";
import { useChat } from "@/stores/chat";
import { useAssistants } from "@/stores/assistants";
import { useSettings } from "@/stores/settings";
import { openSettings } from "@/stores/studio";
import { copy, download } from "@/lib/actions";
import { getModel } from "@/data/catalog";
import {
  buildActivity,
  compact,
  isoDate,
  type Activity,
  type ActivityKey,
  type Breakdown,
  type Ranking,
} from "@/lib/activity";
import { Portrait } from "@/components/agents/Portrait";
import { ModelIcon } from "@/components/ui/Identity";
import { IconButton, ModalFrame, Segments } from "@/components/ui/Controls";
import { ActivityCalendar } from "./ActivityCalendar";
import "@/styles/statistics.css";

const headings = {
  model: ["模型使用率", "模型"],
  agent: ["助理使用率", "助理"],
  topic: ["话题内容量", "话题"],
};
function RankChart({
  kind,
  rows,
  full = false,
}: {
  kind: Breakdown;
  rows: Ranking[];
  full?: boolean;
}) {
  const [open, expand] = useState(false);
  const [metric, change] = useState<ActivityKey>("messages");
  const agents = useAssistants((s) => s.items);
  const [title, unit] = headings[kind];
  const score = (row: Ranking) =>
    metric === "messages" && kind === "agent" ? row.topics.size : row[metric];
  const list = rows.toSorted((a, b) => score(b) - score(a));
  const max = Math.max(1, ...list.map(score));
  const field = metric === "tokens" ? "Tokens" : kind === "agent" ? "话题数" : "消息数";
  return (
    <section className="rank-chart" data-setting={title}>
      <header className="row spread">
        {full ? (
          <Segments
            label="排序依据"
            items={[
              ["messages", kind === "agent" ? "话题数" : "消息数"],
              ["tokens", "Tokens"],
            ]}
            value={metric}
            onChange={change}
          />
        ) : (
          <>
            <h3>{title}</h3>
            <IconButton
              icon={Expand}
              label={"展开" + title}
              size={14}
              onClick={() => expand(true)}
            />
          </>
        )}
      </header>
      <div className="row spread caption">
        <span>{unit}</span>
        {field}
      </div>
      {(full ? list : list.slice(0, 5)).map((row) => {
        const id = row.id;
        const agent = agents.find((a) => a.id === id);
        const name =
          kind === "agent"
            ? (agent?.name ?? "通用对话")
            : kind === "model"
              ? getModel(id).name
              : (row.name ?? id);
        return (
          <div className="row rank-item" key={id}>
            <span className="row flex-one">
              <i style={{ width: (score(row) / max) * 100 + "%" }} />
              {kind === "agent" ? (
                agent ? (
                  <Portrait size={19} icon={agent.icon} />
                ) : (
                  <MessagesSquare size={15} />
                )
              ) : kind === "model" ? (
                <ModelIcon id={id} size={18} />
              ) : (
                <MessageSquare size={15} />
              )}
              <span className="truncate">{name}</span>
            </span>
            <span className="latin">{compact(score(row))}</span>
          </div>
        );
      })}
      {!list.length && <p className="caption">有对话后会在这里显示</p>}
      {open && (
        <ModalFrame title={title} onClose={() => expand(false)}>
          <div className="modal-body">
            <RankChart kind={kind} rows={rows} full />
          </div>
        </ModalFrame>
      )}
    </section>
  );
}

type Totals = { name: string; value: number; last: number }[];
function Highlights({ stats }: { stats: Totals }) {
  return (
    <div className="stats-metrics">
      {stats.map(({ name, value, last }) => (
        <div key={name}>
          <div className="row">
            {name}
            {value > last && last > 0 && (
              <small>+{(((value - last) / last) * 100).toFixed(1)}%</small>
            )}
          </div>
          <strong className="latin">{compact(value)}</strong>
          <span className="caption">
            <b>{compact(last)}</b> 截至上月
          </span>
        </div>
      ))}
    </div>
  );
}
function ShareActivity({
  stats,
  activity,
  close,
}: {
  stats: Totals;
  activity: Activity;
  close: () => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const summary =
    "在 MarkAI 的第 " + activity.age + " 天 · 过去一年活跃 " + activity.active + " 天";
  async function save() {
    if (!canvas.current || busy) return;
    setBusy(true);
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(canvas.current, { pixelRatio: 2, skipFonts: true });
      if (!blob) throw new Error();
      download(blob, "工作台统计-" + isoDate(activity.today) + ".png");
    } catch {
      toast.error("图片生成失败，可以复制文字分享");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalFrame title="分享数据统计" onClose={close}>
      <div className="modal-body">
        <div className="share-activity" ref={canvas}>
          <div className="caption row">
            <CalendarClock size={15} />
            {isoDate(activity.today)} · 个人工作台
          </div>
          <h3>{summary}</h3>
          <div>
            {stats.map((stat) => (
              <span key={stat.name}>
                <strong>{compact(stat.value)}</strong>
                {stat.name}
              </span>
            ))}
          </div>
        </div>
        <p className="caption">仅包含汇总数据，不含姓名、具体话题或消息。</p>
      </div>
      <footer className="modal-footer row">
        <button
          className="btn"
          onClick={() =>
            copy(summary + "\n" + stats.map((s) => s.name + " " + compact(s.value)).join(" · "))
          }
        >
          <Copy />
          复制文字
        </button>
        <button className="btn primary" disabled={busy} onClick={() => void save()}>
          <Download />
          {busy ? "生成中…" : "下载图片"}
        </button>
      </footer>
    </ModalFrame>
  );
}
export function Statistics() {
  const threads = useChat((s) => s.threads);
  const created = useRuntime((s) => s.actor?.created);
  const name = useSettings((s) => s.userName);
  const [now] = useState(Date.now);
  const [share, show] = useState(false);
  const activity = useMemo(() => buildActivity(threads, now, created), [threads, now, created]);
  const { age, today, start, previous, total, ranks } = activity;
  const stats = [
    { name: "使用过的助理", value: total.agents, last: previous.agents },
    { name: "话题数", value: total.topics, last: previous.topics },
    { name: "消息数", value: total.messages, last: previous.messages },
    { name: "累计 Token 数", value: total.tokens, last: previous.tokens },
  ];
  return (
    <>
      <section className="preference-section stats-page">
        <header className="section-title row spread">
          <div className="flex-one">
            <h2>
              {name}，今天是你与 MarkAI 一起工作的第 <b className="latin">{age}</b> 天
            </h2>
            <div className="caption row">
              <span>
                <Clock3 size={13} />
                注册时间：{isoDate(start)}
              </span>
              <span>
                <CalendarClock size={13} />
                更新至：{isoDate(today)}
              </span>
            </div>
          </div>
          <IconButton icon={Share2} label="分享数据统计" onClick={() => show(true)} />
        </header>
        <div className="section-body">
          <Highlights stats={stats} />
          <ActivityCalendar activity={activity} />
          <div className="rankings">
            {(["model", "agent", "topic"] as const).map((kind) => (
              <RankChart key={kind} kind={kind} rows={ranks[kind]} />
            ))}
          </div>
          <footer className="row spread">
            <span className="caption">统计保留的对话与所选版本，Token 以模型实际返回为准。</span>
            <button className="link" onClick={() => openSettings("usage")}>
              查看近期用量
            </button>
          </footer>
        </div>
      </section>
      {share && <ShareActivity stats={stats} activity={activity} close={() => show(false)} />}
    </>
  );
}
