import { useLayoutEffect, useRef, useState, type KeyboardEvent, type CSSProperties } from "react";
import { Blocks, Flame, MessageSquareText } from "lucide-react";
import { Segments } from "@/components/ui/Controls";
import { BadgeText } from "@/components/studio/Elements";
import {
  compact,
  duration,
  isoDate,
  type Activity,
  type ActivityKey,
  type Day,
} from "@/lib/activity";

const names = [
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];
const daysOfWeek = ["日", "一", "二", "三", "四", "五", "六"];
const keys = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 };
const weekday = (day: number) => new Date(day * 86400000).getUTCDay();
function activityLabel(day: Day) {
  return (
    isoDate(day.date) +
    " 周" +
    daysOfWeek[weekday(day.date)] +
    " · " +
    (day.messages ? day.messages + " 条消息，" + day.tokens.toLocaleString() + " Tokens" : "无活动")
  );
}
export function ActivityCalendar({ activity }: { activity: Activity }) {
  const { days, longest, current, active } = activity;
  const [metric, change] = useState<ActivityKey>("tokens");
  const [hover, setHover] = useState<number>();
  const [day, choose] = useState<number>();
  const [cursor, focus] = useState(days.length - 1);
  const grid = useRef<HTMLDivElement>(null);
  const max = Math.max(1, ...days.map((d) => d[metric]));
  const offset = weekday(days[0].date);
  const columns = Math.ceil((offset + days.length) / 7);
  const months = days.flatMap((d, i) => {
    const name = isoDate(d.date);
    const col = Math.floor((i + offset) / 7);
    return name.endsWith("-01") && col < columns - 1
      ? [{ col, name: names[Number(name.slice(5, 7)) - 1] }]
      : [];
  });
  const detail = day === undefined ? undefined : days[day];
  useLayoutEffect(() => {
    const el = grid.current!;
    el.scrollLeft = el.scrollWidth;
  }, []);
  function move(event: KeyboardEvent, index: number) {
    if (!(event.key in keys) && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? days.length - 1
          : Math.min(days.length - 1, Math.max(0, index + keys[event.key as keyof typeof keys]));
    grid.current?.querySelectorAll("button")[next].focus();
  }
  const peak = metric === "tokens" ? "峰值单日 Token" : "峰值单日消息";
  const numbers = [
    [compact(max), peak],
    [duration(Math.max(...days.map((d) => d.seconds))), "最长回复用时"],
    [current + " 天", "当前连续天数"],
    [longest + " 天", "最长连续天数"],
  ];
  return (
    <section className="calendar-block" data-setting="过去一年活跃度">
      <header className="row">
        <h3>过去一年活跃度</h3>
        <Segments
          label="活跃度指标"
          value={metric}
          items={[
            [
              "tokens",
              <span className="row">
                <Blocks size={12} />
                Tokens
              </span>,
            ],
            [
              "messages",
              <span className="row">
                <MessageSquareText size={12} />
                消息数
              </span>,
            ],
          ]}
          onChange={change}
        />
        <span className="flex-one" />
        <BadgeText>{active} 天</BadgeText>
        <BadgeText tone="success">
          <Flame size={12} />
          {current} 天
        </BadgeText>
      </header>
      <div className="calendar-numbers">
        {numbers.map(([value, label]) => (
          <div key={label}>
            <strong>{value}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <div className="year-scroll" ref={grid}>
        <div
          className="year-grid"
          role="group"
          aria-label="年度活动日历，方向键切换日期"
          style={{ "--weeks": columns } as CSSProperties}
          onMouseLeave={() => setHover(undefined)}
        >
          <div className="year-months">
            {months.map(({ name, col }) => (
              <span key={col} style={{ gridColumn: col + 1 }}>
                {name}
              </span>
            ))}
          </div>
          {hover !== undefined && (
            <output
              className="date-hover"
              style={{
                left:
                  "clamp(128px," +
                  ((Math.floor((hover + offset) / 7) + 0.5) / columns) * 100 +
                  "%,100% - 128px)",
              }}
            >
              {activityLabel(days[hover])}
            </output>
          )}
          <div className="year-cells">
            {days.map((item, i) => (
              <button
                key={item.date}
                aria-label={activityLabel(item)}
                aria-pressed={day === i}
                style={!i ? { gridRowStart: offset + 1 } : undefined}
                data-intensity={item[metric] ? Math.min(4, Math.ceil((4 * item[metric]) / max)) : 0}
                tabIndex={cursor === i ? 0 : -1}
                onKeyDown={(e) => move(e, i)}
                onFocus={() => {
                  focus(i);
                  setHover(i);
                }}
                onBlur={() => setHover(undefined)}
                onMouseEnter={() => setHover(i)}
                onClick={() => {
                  choose(day === i ? undefined : i);
                  setHover(undefined);
                }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="row year-legend">
        较少
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} data-intensity={level} />
        ))}
        较多
      </div>
      {detail && (
        <div className="calendar-detail" role="status">
          <b>{activityLabel(detail)}</b>
          {!!detail.topics.length && <p>{detail.topics.join("、")}</p>}
          <button className="link" onClick={() => choose(undefined)}>
            收起
          </button>
        </div>
      )}
    </section>
  );
}
