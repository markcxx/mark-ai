import { create } from "zustand";
import { api, warn } from "@/lib/api";
import { useSettings } from "./settings";

import type { Announcement, Destination } from "../../shared/announcements";
export type { Announcement, Destination };
export { destinations } from "../../shared/announcements";
export type Notice = Pick<Announcement, "id" | "title" | "body" | "time" | "action" | "url"> & {
  type: "announcement" | "approval" | "failure" | "done" | "weekly";
  destination?: Destination;
  threadId?: string;
  turnId?: string;
  read: boolean;
};
const postNotice = (post: Announcement, read = false): Notice => ({
  id: post.id,
  title: post.title,
  body: post.body,
  destination: post.destination,
  action: post.action,
  url: post.url,
  time: post.time,
  type: "announcement",
  read,
});

export const useInbox = create<{ posts: Announcement[]; items: Notice[] }>(() => ({
  posts: [],
  items: [],
}));
export function loadPosts(posts: Announcement[], items = useInbox.getState().items) {
  const known = new Map(items.map((item) => [item.id, item]));
  useInbox.setState({
    posts,
    items: [
      ...posts
        .filter((p) => p.published && p.channel === "inbox")
        .map((p) => postNotice(p, known.get(p.id)?.time === p.time && !!known.get(p.id)?.read)),
      ...items.filter((i) => i.type !== "announcement"),
    ].sort((a, b) => b.time - a.time),
  });
}
export function useMessages() {
  const posts = useSettings((p) => p.noticeInbox);
  const weekly = useSettings((p) => p.noticeWeekly);
  const all = useInbox((s) => s.items);
  return all.filter((m) =>
    m.type === "announcement" ? posts : m.type === "weekly" ? weekly : true,
  );
}

export async function updatePost(post: Announcement) {
  try {
    loadPosts(await api<Announcement[]>("admin/announcements", "PUT", post));
    return true;
  } catch (e) {
    warn(e);
    return false;
  }
}
export async function removePost(id: string) {
  try {
    loadPosts(await api<Announcement[]>("admin/announcements/" + encodeURIComponent(id), "DELETE"));
    return true;
  } catch (e) {
    warn(e);
    return false;
  }
}
export function markRead(ids: string[]) {
  useInbox.setState((s) => ({
    items: s.items.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)),
  }));
}
export function notifyInbox(item: Notice) {
  useInbox.setState((s) => ({ items: [item, ...s.items.filter((n) => n.id !== item.id)] }));
}
export function removeNotice(id: string) {
  useInbox.setState((s) => ({ items: s.items.filter((n) => n.id !== id) }));
}
export function isQuietTime(
  { quiet, quietStart, quietEnd }: { quiet: boolean; quietStart: string; quietEnd: string },
  date = new Date(),
) {
  if (!quiet || !quietStart || !quietEnd) return false;
  const now = date.toTimeString().slice(0, 5);
  return quietStart < quietEnd
    ? now >= quietStart && now < quietEnd
    : now >= quietStart || now < quietEnd;
}
