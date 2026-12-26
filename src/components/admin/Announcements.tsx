import { useState } from "react";
import { Trash2, Archive, ArrowUpRight, Mail, PenLine, Plus } from "lucide-react";
import { toast } from "sonner";
import { destinations, type Announcement, useInbox, removePost, updatePost } from "@/stores/inbox";
import { ui } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { openSettings } from "@/stores/studio";
import { uid } from "@/lib/id";
import { dateLabel, timeLabel } from "@/lib/actions";
import { channels, allowedLink, postLink, type Channel } from "../../../shared/announcements";
import { IconButton, Picker, Toggle } from "@/components/ui/Controls";
import { BadgeText, Jump, PageActions } from "@/components/studio/Elements";

function blank(): Announcement {
  return {
    id: uid(),
    title: "",
    body: "",
    channel: "inbox",
    closable: true,
    destination: "none",
    published: false,
    time: Date.now(),
  };
}
export function Announcements() {
  const posts = useInbox((s) => s.posts);
  const [post, set] = useState(blank);
  const enabled = useSettings((s) => s.noticeInbox);
  const previous = posts.find((p) => p.id === post.id);
  const dirty = previous
    ? post !== previous
    : !!(post.title.trim() || post.body.trim() || post.destination !== "none");
  const [busy, setBusy] = useState(false);
  const link = postLink(post);
  const valid =
    !busy && post.title.trim() && post.body.trim() && (post.destination !== "custom" || !!link);
  const replacing =
    post.channel !== "inbox" &&
    posts.find((p) => p.id !== post.id && p.published && p.channel === post.channel);
  function publish() {
    if (!replacing) {
      void apply(true);
      return;
    }
    ui.show({
      type: "confirm",
      title: "替换当前公告？",
      detail:
        channels[post.channel] + "会改为展示新公告，「" + replacing.title + "」将保留为草稿。",
      action: "替换并发布",
      onConfirm: () => apply(true),
    });
  }
  function load(next: Announcement) {
    if (dirty)
      ui.show({
        type: "confirm",
        title: "放弃未保存的内容？",
        detail: "切换公告后，这次编辑的内容会丢失。",
        action: "放弃编辑",
        onConfirm: () => set(next),
      });
    else set(next);
  }
  async function apply(published: boolean) {
    if (!valid) return;
    setBusy(true);
    const saved = await updatePost({
      ...post,
      time: Date.now(),
      published,
      title: post.title.trim(),
      body: post.body.trim(),
    });
    setBusy(false);
    if (!saved) return;
    toast.success(published ? "已发布至" + channels[post.channel] : "已保存公告草稿");
    set(blank());
  }
  function unpublish(item: Announcement) {
    ui.show({
      type: "confirm",
      title: "撤下公告？",
      detail: "「" + item.title + "」会从" + channels[item.channel] + "移除，并保留在草稿中。",
      action: "撤下公告",
      onConfirm: async () => {
        const draft = { ...item, published: false, time: Date.now() };
        if (!(await updatePost(draft))) return;
        if (post.id === item.id) set(draft);
        toast.success("已撤下公告");
      },
    });
  }
  return (
    <>
      <PageActions
        actions={
          previous ? (
            <button className="btn sm" onClick={() => load(blank())}>
              <Plus size={14} />
              新建公告
            </button>
          ) : (
            <Jump onClick={() => openSettings("notifications")}>通知设置</Jump>
          )
        }
      />
      <form
        className="ops-compose"
        onSubmit={(e) => {
          e.preventDefault();
          publish();
        }}
      >
        <div className="ops-post">
          <div className="row spread ops-channel">
            <Picker
              label="展示位置"
              items={Object.entries(channels)}
              value={post.channel}
              onChange={(channel) => set({ ...post, channel: channel as Channel })}
            />
            {post.channel !== "inbox" && (
              <div className="row caption">
                允许关闭
                <Toggle
                  label="允许关闭"
                  value={post.closable}
                  onChange={(closable) => set({ ...post, closable })}
                />
              </div>
            )}
          </div>
          <label>
            标题
            <input
              className="field"
              placeholder="用一句话概括公告内容"
              value={post.title}
              onChange={(e) => set({ ...post, title: e.target.value })}
              maxLength={56}
            />
          </label>
          <label>
            正文
            <textarea
              className="field"
              placeholder="输入具体的更新内容或操作说明…"
              value={post.body}
              onChange={(e) => set({ ...post, body: e.target.value })}
              rows={5}
              maxLength={1200}
            />
          </label>
          <div className="row spread">
            <Picker
              label="公告跳转页面"
              items={Object.entries(destinations)}
              value={post.destination}
              onChange={(v) => set({ ...post, destination: v as Announcement["destination"] })}
            />
            <span className="caption">{post.body.length} / 1200</span>
          </div>
          {post.destination === "custom" && (
            <>
              <label>
                按钮文字
                <input
                  className="field"
                  value={post.action || ""}
                  maxLength={24}
                  onChange={(e) => set({ ...post, action: e.target.value })}
                  placeholder="了解更多"
                />
              </label>
              <label>
                目标链接
                <input
                  className="field"
                  value={post.url || ""}
                  maxLength={2048}
                  placeholder="https:// 或站内路径 /…"
                  onChange={(e) => set({ ...post, url: e.target.value })}
                />
                {!!post.url && !allowedLink(post.url.trim()) && (
                  <span role="alert" className="caption danger">
                    请使用有效的 HTTPS、站内或邮箱链接
                  </span>
                )}
              </label>
            </>
          )}
          <div className="row ops-submit">
            {previous && (
              <button type="button" className="plain-btn" onClick={() => load(blank())}>
                取消
              </button>
            )}
            <span className="flex-one" />
            {!previous?.published && (
              <button
                type="button"
                disabled={!valid || !dirty}
                className="btn"
                onClick={() => apply(false)}
              >
                保存草稿
              </button>
            )}
            <button
              className="btn primary"
              type="submit"
              disabled={!valid || (!dirty && previous?.published)}
            >
              {previous?.published ? "更新公告" : "发布公告"}
            </button>
          </div>
        </div>
        <aside className="ops-post-preview">
          <div className="row caption">
            <Mail size={15} />
            {channels[post.channel]}预览
          </div>
          <article className="inbox-article">
            <h3>{post.title || "公告标题"}</h3>
            <time>MarkAI · {dateLabel(Date.now())}</time>
            <p>
              {post.body ||
                (post.channel === "inbox"
                  ? "发布后，开启站点公告的成员可以在工作台收件箱中阅读。"
                  : "发布后，访客也可以阅读这条公告。")}
            </p>
            {link && (
              <span className="row">
                {link.label}
                <ArrowUpRight size={14} />
              </span>
            )}
          </article>
          {post.channel !== "inbox" && (
            <div className="ops-visibility">
              访客可见 · {post.closable ? "允许关闭" : "持续展示"}
              {replacing && " · 将替换当前公告"}
            </div>
          )}
        </aside>
      </form>
      {!enabled && post.channel === "inbox" && (
        <p className="studio-note">
          当前账户已关闭站点公告，可在
          <button className="link" onClick={() => openSettings("notifications")}>
            通知设置
          </button>
          中开启。
        </p>
      )}
      <div className="ops-heading row spread">
        <h2>公告记录</h2>
        <span className="caption">{posts.length} 条</span>
      </div>
      <div className="ops-list ops-posts">
        {posts.map((item) => (
          <div className="ops-entry" key={item.id}>
            <button className="ops-name row" onClick={() => load(item)}>
              <span className="flex-one">
                <b className="truncate">{item.title}</b>
                <small className="truncate">
                  {dateLabel(item.time)} {timeLabel(item.time)} · {channels[item.channel]}
                  {item.destination !== "none" && " · " + destinations[item.destination]}
                </small>
              </span>
            </button>
            <BadgeText tone={item.published ? "success" : "neutral"}>
              {item.published ? "已发布" : "草稿"}
            </BadgeText>
            <div className="ops-actions row">
              <IconButton
                label={"编辑公告 " + item.title}
                icon={PenLine}
                size={15}
                onClick={() => load(item)}
              />
              {!item.published && (
                <IconButton
                  icon={Trash2}
                  size={15}
                  label={"删除公告 " + item.title}
                  onClick={() =>
                    ui.show({
                      type: "confirm",
                      title: "删除公告草稿？",
                      detail: "「" + item.title + "」将被永久删除。",
                      action: "删除草稿",
                      onConfirm: async () => {
                        if (await removePost(item.id)) {
                          if (post.id === item.id) set(blank());
                          toast.success("已删除草稿");
                        }
                      },
                    })
                  }
                />
              )}
              {item.published && (
                <IconButton
                  label={"撤下公告 " + item.title}
                  icon={Archive}
                  size={16}
                  onClick={() => unpublish(item)}
                />
              )}
            </div>
          </div>
        ))}
      </div>
      {!posts.length && <p className="studio-note">暂无公告。选择展示位置后，可以先保存草稿。</p>}
    </>
  );
}
