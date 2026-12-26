import { useSettings } from "@/stores/settings";
import { toast } from "sonner";
import type { Thread, Turn, WorkspaceFile } from "./types";
import { externalCitations } from "./answerText";
import { replyText } from "./progress";
import {
  activeReply,
  restoreThread,
  deleteThread,
  removeMessages,
  updateThread,
} from "@/stores/chat";
import { ui } from "@/stores/ui";

export function confirmDelete(thread: Thread) {
  ui.show({
    type: "confirm",
    title: "删除对话？",
    detail: "「" + thread.title + "」会移到回收站，可在设置中还原。",
    action: "删除对话",
    onConfirm: () => {
      deleteThread(thread.id);
      toast.success("已移到回收站", {
        action: { label: "撤销", onClick: () => restoreThread(thread.id) },
      });
    },
  });
}
export function confirmRemove(ids: string[]) {
  ui.show({
    type: "confirm",
    title: "删除所选问答？",
    detail: "将同时移除所选的 " + ids.length + " 条提问及对应的回复。",
    action: "删除问答",
    onConfirm: () => {
      removeMessages(ids);
      toast.success("已移除所选问答");
    },
  });
}
export function pin(thread: Thread) {
  updateThread(thread.id, { pinned: !thread.pinned });
  toast(thread.pinned ? "已取消置顶" : "已置顶对话");
}
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("已复制到剪贴板");
  } catch {
    toast.error("无法访问剪贴板，请选中文本复制");
  }
}
export function serialize(turns: Turn[]) {
  return turns
    .map(
      (turn) =>
        "## " +
        turn.prompt +
        "\n\n" +
        externalCitations(replyText(activeReply(turn)), activeReply(turn).sources),
    )
    .join("\n\n---\n\n");
}
export function download(blob: Blob, filename: string) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.download = filename;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function saveText(text: string, filename: string) {
  download(new Blob([text], { type: "text/plain;charset=utf-8" }), filename);
}
export async function saveFile(file: WorkspaceFile) {
  try {
    if (file.url) {
      const res = await fetch(file.url);
      if (!res.ok) throw Error();
      const blob = await res.blob();
      download(blob, file.name);
    } else saveText(file.content ?? "", file.name);
    toast.success("已开始下载");
  } catch {
    toast.error("没有生成下载文件，请重试");
  }
}
export const timeLabel = (time: number) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: useSettings.getState().timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(time);
export const dateLabel = (time: number) =>
  new Intl.DateTimeFormat("zh-CN", {
    timeZone: useSettings.getState().timezone,
    month: "short",
    day: "numeric",
  }).format(time);
