import type { Thread } from "./types";
import { replyText } from "./progress";

export type ActivityKey = "tokens" | "messages";
export type Day = {
  date: number;
  tokens: number;
  messages: number;
  seconds: number;
  topics: string[];
};
export type Breakdown = "model" | "agent" | "topic";
export type Ranking = {
  id: string;
  name?: string;
  messages: number;
  tokens: number;
  topics: Set<string>;
};
type Sample = {
  day: number;
  agent: string;
  model: string;
  topic: string;
  title: string;
  tokens: number;
  messages: number;
  seconds: number;
};
const unit = 86400000;

// Date values are UTC day indices of local calendar dates, so DST cannot skip a cell.
function dayOf(ms: number) {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / unit;
}
export function isoDate(date: number) {
  return new Date(date * unit).toISOString().slice(0, 10);
}
export const compact = (n: number) =>
  n >= 1000000
    ? (n / 1000000).toFixed(1) + "M"
    : n >= 1000
      ? (n / 1000).toFixed(1) + "K"
      : n.toLocaleString("zh-CN");
export const duration = (seconds: number) =>
  Math.floor(seconds / 60) ? Math.floor(seconds / 60) + "m " + (seconds % 60) + "s" : seconds + "s";

function aggregate(items: Sample[], key: Breakdown) {
  const totals = new Map<string, Ranking>();
  for (const item of items) {
    const id = item[key];
    const row = totals.get(id) ?? {
      id,
      name: key === "topic" ? item.title : undefined,
      messages: 0,
      tokens: 0,
      topics: new Set<string>(),
    };
    row.messages += item.messages;
    row.tokens += item.tokens;
    row.topics.add(item.topic);
    totals.set(id, row);
  }
  return Array.from(totals.values());
}
function total(items: Sample[]) {
  return {
    agents: new Set(items.filter((s) => s.agent !== "mark").map((s) => s.agent)).size,
    topics: new Set(items.map((s) => s.topic)).size,
    messages: items.reduce((sum, s) => sum + s.messages, 0),
    tokens: items.reduce((sum, s) => sum + s.tokens, 0),
  };
}
export function buildActivity(threads: Thread[], now: number, created = now) {
  const today = dayOf(now);
  const samples: Sample[] = [];
  for (const thread of threads)
    for (const turn of thread.turns) {
      const reply = turn.replies[turn.current];
      const text = replyText(reply);
      samples.push({
        topic: thread.id,
        title: thread.title,
        day: dayOf(reply.time),
        tokens: (reply.usage?.input || 0) + (reply.usage?.output || 0),
        messages: text || reply.blocks.length ? 2 : 1,
        seconds: Math.round(reply.duration),
        agent: reply.assistant ?? thread.assistant ?? "mark",
        model: reply.modelId,
      });
    }
  const days: Day[] = Array.from({ length: 365 }, (_, i) => ({
    date: today - 364 + i,
    tokens: 0,
    messages: 0,
    seconds: 0,
    topics: [],
  }));
  for (const item of samples) {
    const day = days[item.day - today + 364];
    if (!day) continue;
    day.tokens += item.tokens;
    day.messages += item.messages;
    day.seconds = Math.max(day.seconds, item.seconds);
    if (!day.topics.includes(item.title)) day.topics.push(item.title);
  }
  let current = 0,
    longest = 0,
    active = 0;
  for (const day of days) {
    if (day.messages) {
      current++;
      active++;
    } else current = 0;
    longest = Math.max(current, longest);
  }
  const previous = total(
    samples.filter((s) => isoDate(s.day).slice(0, 7) < isoDate(today).slice(0, 7)),
  );
  const ranks = {
    model: aggregate(samples, "model"),
    agent: aggregate(samples, "agent"),
    topic: aggregate(samples, "topic"),
  };
  const start = dayOf(created);
  return {
    days,
    current,
    longest,
    active,
    previous,
    total: total(samples),
    today,
    start,
    age: Math.max(1, today - start + 1),
    ranks,
  };
}
export type Activity = ReturnType<typeof buildActivity>;
