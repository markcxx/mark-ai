import { useEffect } from "react";
import { toast } from "sonner";
import { playSample } from "@/lib/chime";
import { findReply, openThread, useChat } from "@/stores/chat";
import { isQuietTime, notifyInbox, removeNotice, type Notice } from "@/stores/inbox";
import { useSettings } from "@/stores/settings";
import { leaveStudio, useStudio } from "@/stores/studio";
import { useView } from "@/stores/ui";

export function useNotifications() {
  useEffect(
    () =>
      useChat.subscribe((next, old) => {
        if (next.run === old.run) return;
        const approval = next.run?.stage === "approval";
        if (old.run?.stage === "approval" && !approval) removeNotice(old.run.replyId);
        const run = approval ? next.run : !next.run ? old.run : null;
        if (!run) return;
        const reply = findReply(next, run.replyId);
        const thread = next.threads.find((t) => t.id === run.threadId);
        if (!reply || !thread || (reply.stopped && !reply.error)) return;
        const settings = useSettings.getState();
        const failed = !!reply.error;
        if (!approval && !failed && reply.duration < Number(settings.notifyMinDuration)) return;
        if (
          approval ? !settings.noticeTools : failed ? !settings.noticeAlert : !settings.noticeDone
        )
          return;
        const view = useView.getState();
        const reading =
          !document.hidden &&
          !useStudio.getState().route &&
          view.section === "chat" &&
          view.view === "chats" &&
          !view.modal;
        const item: Notice = {
          type: approval ? "approval" : failed ? "failure" : "done",
          id: reply.id,
          title: approval ? "工具正在等待确认" : failed ? "回复已中断" : "回复已完成",
          body: thread.title,
          threadId: thread.id,
          turnId: run.turnId,
          time: Date.now(),
          read: reading,
        };
        notifyInbox(item);
        if (reading || isQuietTime(settings)) return;
        const open = () => {
          window.focus();
          if (useStudio.getState().route) leaveStudio();
          openThread(thread.id, run.turnId);
        };
        toast(item.title, { description: item.body, action: { label: "查看", onClick: open } });
        playSample(settings.noticeSound, settings.noticeVolume);
        if (
          document.hidden &&
          settings.desktopNotify &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            const notice = new Notification("MarkAI · " + item.title, {
              tag: reply.id,
              silent: true,
            });
            notice.onclick = () => {
              notice.close();
              open();
            };
          } catch {
            /* Mobile browsers may only permit service worker notifications. */
          }
        }
      }),
    [],
  );
}
