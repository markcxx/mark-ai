import { useLabels } from "@/hooks/useLabels";
import { emojiPath } from "@/lib/assets";
import { useState } from "react";
import { openSettings } from "@/stores/studio";
import { AgentNavigation } from "@/components/agents/AgentNavigation";
import { useCurrentAgent } from "@/hooks/useAgentWorkspace";
import { Inbox } from "./Inbox";
import { Assistants } from "./Assistants";
import {
  CircleEllipsis,
  ChartNoAxesColumn,
  Search,
  Tag,
  Settings2,
  ChevronDown,
  Ellipsis,
  PanelLeft,
  PanelLeftDashed,
  PenLine,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { Account, SidebarFooter } from "./Account";
import { topicIcon, navItems } from "./navigation";
import { ModelIcon } from "@/components/ui/Identity";
import * as Dialog from "@radix-ui/react-dialog";
import clsx from "clsx";
import { IconButton, Menu, Submenu, MenuItem, Divider, Hint } from "@/components/ui/Controls";

import { toggleLabel, openThread, useChat, activeReply } from "@/stores/chat";
import { setPrefs, useSettings } from "@/stores/settings";
import { ui, useView } from "@/stores/ui";
import { useMobile } from "@/hooks/useViewport";
import { confirmDelete, pin } from "@/lib/actions";
import type { Thread } from "@/lib/types";
import { ResizeHandle } from "./ResizeHandle";

export function ThreadItems({ thread }: { thread: Thread }) {
  const labels = useChat((s) => s.labels);
  return (
    <>
      <MenuItem icon={PenLine} onSelect={() => ui.show({ type: "rename", threadId: thread.id })}>
        重命名
      </MenuItem>
      <MenuItem icon={thread.pinned ? PinOff : Pin} onSelect={() => pin(thread)}>
        {thread.pinned ? "取消置顶" : "置顶对话"}
      </MenuItem>
      <Submenu icon={Tag} label="设置标签">
        {labels.map((l) => (
          <MenuItem
            key={l.id}
            onSelect={() => toggleLabel(l, thread.id)}
            checked={l.threads.includes(thread.id)}
          >
            <i className="label-swatch" style={{ background: l.color }} />
            {l.name}
          </MenuItem>
        ))}
        {labels.length > 0 && <Divider />}
        <MenuItem icon={Settings2} onSelect={() => openSettings("labels")}>
          管理标签
        </MenuItem>
      </Submenu>
      <Divider />
      <MenuItem icon={Trash2} danger onSelect={() => confirmDelete(thread)}>
        删除对话
      </MenuItem>
    </>
  );
}

function SessionRow({ thread }: { thread: Thread }) {
  const [menu, setMenu] = useState(false);
  const marks = useSettings((p) => p.historyMarks);
  const current = useChat((s) => s.activeId === thread.id);
  const loading = useChat((s) => s.run?.threadId === thread.id);
  const active = useView((s) => s.view === "chats" && s.section === "chat") && current;
  return (
    <div className={clsx("session-row", (active || menu) && "chosen", menu && "show-menu")}>
      <Hint label={thread.title.length >= 13 ? thread.title : null} side="right">
        <button
          className="session-open"
          aria-current={active ? "page" : undefined}
          onClick={() => openThread(thread.id)}
        >
          {marks !== "none" && (
            <span className="nav-glyph">
              {marks === "model" ? (
                <ModelIcon id={activeReply(thread.turns[0]).modelId} size={17} />
              ) : (
                <img alt="" src={emojiPath(topicIcon(thread))} />
              )}
            </span>
          )}
          {marks === "none" && (
            <span className="nav-glyph">{thread.pinned && <Pin size={12} />}</span>
          )}
          <span className="truncate">{thread.title}</span>
          {loading && <span className="live-dot" aria-label="生成中" />}
        </button>
      </Hint>
      <Menu
        open={menu}
        onOpenChange={setMenu}
        trigger={
          <IconButton
            className="session-more"
            label={thread.title + "的选项"}
            icon={Ellipsis}
            size={16}
            hideHint
          />
        }
      >
        <ThreadItems thread={thread} />
      </Menu>
    </div>
  );
}
function History() {
  const label = useLabels();
  const threads = useChat((s) => s.threads);
  const active = useChat((s) => s.activeId);
  const showAgents = useSettings((s) => s.assistantList);
  const [all, toggle] = useState(false);
  const [filter, choose] = useState("");
  const groups = useChat((s) => s.labels);
  const show = useSettings((s) => s.showLabelsInSidebar);
  const current = show && groups.find((l) => l.id === filter);
  const recent = threads
    .filter((t) => !current || current.threads.includes(t.id))
    .toSorted((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);
  const first = recent.slice(0, 5);
  const selected = recent.find((t) => t.id === active);
  if (selected && !first.includes(selected)) first[4] = selected;
  return (
    <div className="history" aria-label="历史对话">
      {showAgents && <Assistants />}
      <section className="session-group recent-group">
        <button className="group-label" aria-expanded={all} onClick={() => toggle(!all)}>
          {label("最近")}
          <ChevronDown size={12} />
        </button>
        {show && groups.length > 0 && (
          <div className="thread-tags" role="group" aria-label="按标签筛选">
            <button aria-pressed={!current} onClick={() => choose("")}>
              全部
            </button>
            {groups.map((l) => (
              <button
                key={l.id}
                aria-pressed={filter === l.id}
                onClick={() => choose(filter === l.id ? "" : l.id)}
              >
                <i style={{ background: l.color }} />
                <span className="truncate">{l.name}</span>
              </button>
            ))}
          </div>
        )}
        {current && !recent.length && <div className="empty">该标签下还没有对话</div>}
        {(all ? recent : first).map((t) => (
          <SessionRow key={t.id} thread={t} />
        ))}
        {recent.length > 5 && (
          <button className="session-open more-history" onClick={() => toggle(!all)}>
            <span className="nav-glyph">
              <Ellipsis size={16} />
            </span>
            {label(all ? "收起" : "更多")}
          </button>
        )}
        {!threads.length && <div className="empty">还没有历史对话</div>}
      </section>
    </div>
  );
}

function Navigation({ small }: { small: boolean }) {
  const label = useLabels();
  const view = useView((s) => s.view);
  const mobile = useMobile();
  const order = useSettings((p) => p.navOrder),
    hidden = useSettings((p) => p.navHidden);
  const section = useView((s) => s.section);
  const blank = useChat((s) => s.activeId === "new");
  const agent = useCurrentAgent();
  const threads = useChat((s) => s.threads);
  if (agent)
    return (
      <AgentNavigation agent={agent} small={small}>
        {threads
          .filter((t) => t.assistant === agent.id)
          .toSorted((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt)
          .map((t) => (
            <SessionRow key={t.id} thread={t} />
          ))}
      </AgentNavigation>
    );
  return (
    <div className={clsx("sidebar-inner", small && "is-rail")}>
      <div className="sidebar-top">
        <Account small={small} />
        <div className="row sidebar-quick">
          <IconButton
            icon={PanelLeft}
            size={15}
            side="right"
            label={small ? "展开侧边栏" : "收起侧边栏"}
            onClick={() => (mobile ? ui.drawer(false) : setPrefs({ collapsed: !small }))}
          />
          {!small && <Inbox />}
          {!small && (
            <IconButton
              icon={Search}
              size={15}
              label={label("搜索对话")}
              onClick={() => ui.show({ type: "search" })}
            />
          )}
        </div>
      </div>
      <nav className="sidebar-nav">
        {order
          .filter((id) => !hidden.includes(id))
          .map((id) => {
            const { name, icon: Icon, action } = navItems[id];
            const active =
              (id === view && section === "chat") ||
              (id === "new" && view === "chats" && section === "chat" && blank);
            return (
              <Hint key={id} side="right" label={small ? label(name) : null}>
                <button
                  aria-current={active ? "page" : undefined}
                  className={"nav-link nav-" + id}
                  aria-label={label(id === "new" ? "新对话" : name)}
                  onClick={action}
                >
                  <span className="nav-glyph">
                    <Icon size={18} />
                  </span>
                  {!small && (
                    <>
                      <span>{label(name)}</span>
                    </>
                  )}
                </button>
              </Hint>
            );
          })}
        <Menu
          side={small ? "right" : "bottom"}
          align="start"
          trigger={
            <button
              className="nav-link"
              aria-label="更多导航"
              aria-current={view === "rankings" ? "page" : undefined}
            >
              <span className="nav-glyph">
                <CircleEllipsis size={16} />
              </span>
              {!small && label("更多")}
            </button>
          }
        >
          {hidden
            .filter((id) => id !== "search" || small)
            .map((id) => (
              <MenuItem key={id} icon={navItems[id].icon} onSelect={navItems[id].action}>
                {label(navItems[id].name)}
              </MenuItem>
            ))}
          <MenuItem icon={ChartNoAxesColumn} onSelect={() => ui.navigate("rankings")}>
            {label("模型排名")}
          </MenuItem>
          <Divider />
          <MenuItem icon={PanelLeftDashed} onSelect={() => ui.show({ type: "customize" })}>
            {label("自定义侧边栏")}
          </MenuItem>
        </Menu>
      </nav>
      {!small ? <History /> : <div className="flex-one" />}
      <SidebarFooter />
    </div>
  );
}

export function Sidebar() {
  const mobile = useMobile();
  const drawer = useView((s) => s.drawer);
  const collapsed = useSettings((p) => p.collapsed);
  const width = useSettings((p) => p.sidebarWidth);
  if (mobile)
    return (
      <Dialog.Root open={drawer} onOpenChange={ui.drawer}>
        <Dialog.Portal>
          <Dialog.Overlay className="backdrop" />
          <Dialog.Content className="drawer" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">侧边栏</Dialog.Title>
            <Navigation small={false} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  return (
    <aside className="sidebar" style={{ width: collapsed ? 56 : width }}>
      <Navigation small={collapsed} />
      {!collapsed && (
        <ResizeHandle
          label="调整侧边栏宽度"
          value={width}
          min={212}
          max={340}
          onChange={(sidebarWidth) => setPrefs({ sidebarWidth })}
          reset={267}
        />
      )}
    </aside>
  );
}
