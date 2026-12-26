import { ArrowUpRight, ChevronRight, Megaphone, X } from "lucide-react";
import { useState } from "react";
import { useInbox } from "@/stores/inbox";
import { IconButton, Popover } from "@/components/ui/Controls";
import { type Channel, postLink } from "../../../shared/announcements";
import "@/styles/site-notice.css";

export function SiteNotice({ channel }: { channel: Exclude<Channel, "inbox"> }) {
  const item = useInbox((s) => s.posts.find((p) => p.published && p.channel === channel));
  const [hidden, hide] = useState(() => localStorage.getItem("markai:notice:" + channel));
  const revision = item && item.id + ":" + item.time;
  if (!item || !revision || (item.closable && revision === hidden))
    return channel === "home" ? <span className="empty-title">新对话</span> : null;
  const link = postLink(item);
  return (
    <div className="site-notice row">
      <Popover
        className="notice-details"
        trigger={
          <button type="button" className="row notice-trigger">
            <Megaphone size={15} />
            <span className="truncate">{item.title}</span>
            <ChevronRight size={14} />
          </button>
        }
      >
        <strong>{item.title}</strong>
        <p>{item.body}</p>
        {link && (
          <a
            className="row"
            href={link.url}
            target={item.destination === "custom" ? "_blank" : undefined}
            rel="noopener noreferrer"
          >
            {link.label}
            <ArrowUpRight size={14} />
          </a>
        )}
      </Popover>
      {item.closable && (
        <IconButton
          size={14}
          icon={X}
          label="关闭公告"
          onClick={() => {
            hide(revision);
            localStorage.setItem("markai:notice:" + channel, revision);
          }}
        />
      )}
    </div>
  );
}
