import { requireAccount } from "@/stores/runtime";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BookCheck,
  ChartNoAxesColumn,
  CheckCheck,
  CircleAlert,
  Inbox as Tray,
  Megaphone,
  ShieldQuestion,
} from "lucide-react";
import { toast } from "sonner";
import { postLink } from "../../../shared/announcements";
import { markRead, useMessages, type Notice } from "@/stores/inbox";
import { openThread, useChat } from "@/stores/chat";
import { openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { dateLabel, timeLabel } from "@/lib/actions";
import { IconButton, Popover } from "@/components/ui/Controls";
import "@/styles/inbox.css";

const icons = {
  approval: ShieldQuestion,
  failure: CircleAlert,
  done: BookCheck,
  announcement: Megaphone,
  weekly: ChartNoAxesColumn,
};
export function Inbox() {
  const [open, show] = useState(false);
  const [selected, select] = useState<string | null>(null);
  const [unreadOnly, filter] = useState(false);
  const list = useMessages();
  const unread = list.filter((n) => !n.read);
  const visible = unreadOnly ? unread : list;
  const target = list.find((n) => n.id === selected);
  const link = target && postLink(target);
  function navigate(item: Notice) {
    show(false);
    if (item.threadId) {
      if (!useChat.getState().threads.some((t) => t.id === item.threadId)) {
        toast("对话已移至回收站或被删除");
        return;
      }
      openThread(item.threadId, item.turnId);
      return;
    }
    const id = item.destination;
    if (!id || id === "none" || id === "custom") return;
    if (id === "usage") openSettings(id);
    else ui.navigate(id);
  }
  return (
    <Popover
      className="inbox-panel"
      align="start"
      open={open}
      onOpenChange={(v) => {
        if (v && !requireAccount()) return;
        show(v);
        select(null);
        filter(false);
      }}
      trigger={
        <IconButton label="收件箱" icon={Tray} size={15} className="inbox-toggle">
          {unread.length > 0 && <i aria-label={unread.length + " 条未读"} />}
        </IconButton>
      }
    >
      <div className="row inbox-head">
        {target ? (
          <>
            <IconButton icon={ArrowLeft} label="返回收件箱" onClick={() => select(null)} />
            <strong className="flex-one">站点公告</strong>
          </>
        ) : (
          <>
            <strong className="flex-one">
              收件箱{unread.length > 0 && <span>{unread.length}</span>}
            </strong>
            <button
              className="plain-btn"
              aria-pressed={unreadOnly}
              onClick={() => filter(!unreadOnly)}
            >
              只看未读
            </button>
            <IconButton
              label="全部标为已读"
              icon={CheckCheck}
              size={16}
              disabled={!unread.length}
              onClick={() => markRead(unread.map((m) => m.id))}
            />
          </>
        )}
        <IconButton
          label="通知设置"
          icon={Bell}
          size={15}
          onClick={() => {
            show(false);
            openSettings("notifications");
          }}
        />
      </div>
      {target ? (
        <article className="inbox-article">
          <h3>{target.title}</h3>
          <time>
            MarkAI · {dateLabel(target.time)} {timeLabel(target.time)}
          </time>
          <p>{target.body}</p>
          {link &&
            (target.destination === "custom" ? (
              <a href={link.url} target="_blank" rel="noopener noreferrer" className="plain-btn">
                {link.label}
                <ArrowUpRight size={14} />
              </a>
            ) : (
              <button className="plain-btn" onClick={() => navigate(target)}>
                {link.label}
                <ArrowUpRight size={14} />
              </button>
            ))}
        </article>
      ) : (
        <div className="inbox-items">
          {visible.map((item) => {
            const Icon = icons[item.type];
            return (
              <button
                className="inbox-row"
                key={item.id}
                data-read={item.read}
                onClick={() => {
                  markRead([item.id]);
                  if (item.type === "announcement") select(item.id);
                  else navigate(item);
                }}
              >
                <span className="notice-icon">
                  <Icon size={16} />
                </span>
                <div className="flex-one">
                  <span className="row">
                    <b className="flex-one truncate">{item.title}</b>
                    <time>
                      {dateLabel(item.time)} {timeLabel(item.time)}
                    </time>
                  </span>
                  <span className="notice-words">{item.body}</span>
                </div>
              </button>
            );
          })}
          {!visible.length && (
            <div className="empty">
              <Tray size={24} />
              {unreadOnly ? "没有未读通知" : "暂时没有通知"}
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}
