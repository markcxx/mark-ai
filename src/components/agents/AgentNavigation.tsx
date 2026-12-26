import { useState, type ReactNode } from "react";
import {
  Check,
  ChevronLeft,
  ChevronsUpDown,
  ChevronDown,
  Layers,
  MessageSquarePlus,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { getModel } from "@/data/catalog";
import { switchAgent } from "@/hooks/useAgentWorkspace";
import { useAssistants, type Assistant } from "@/stores/assistants";
import { goHome, newThread, useChat } from "@/stores/chat";
import { useModelFallback } from "@/stores/registry";
import { ui, useView } from "@/stores/ui";
import { Portrait } from "./Portrait";
import { IconButton, Popover, Hint } from "@/components/ui/Controls";
import { SidebarFooter } from "@/components/shell/Account";
import { EditAssistant } from "./AssistantEditor";

function AgentSwitch({ agent }: { agent: Assistant }) {
  const [open, set] = useState(false);
  const [adding, add] = useState(false);
  const [query, search] = useState("");
  const agents = useAssistants((s) => s.items);
  const resolve = useModelFallback();
  const list = agents.filter((a) =>
    (a.name + a.job + getModel(resolve(a.model)).name)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const choose = (id: string) => {
    set(false);
    search("");
    if (id !== agent.id) switchAgent(id);
  };
  return (
    <>
      <Popover
        align="start"
        open={open}
        onOpenChange={(v) => {
          set(v);
          search("");
        }}
        className="agent-switcher"
        trigger={
          <button className="agent-switch row" aria-label={"切换助理，" + agent.name}>
            <Portrait icon={agent.icon} size={24} />
            <b className="truncate">{agent.name}</b>
            <ChevronsUpDown size={13} />
          </button>
        }
      >
        <label className="row switch-query">
          <Search size={15} />
          <input
            autoFocus
            aria-label="搜索助理"
            placeholder="搜索助理或模型…"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && list.length && !e.nativeEvent.isComposing) {
                e.preventDefault();
                choose(list[0].id);
              }
            }}
          />
        </label>
        <div className="agent-switch-list">
          {list.map((a) => (
            <button key={a.id} className="menu-item" onClick={() => choose(a.id)}>
              <Portrait icon={a.icon} size={29} />
              <span className="flex-one">
                <b className="truncate">{a.name}</b>
                <span className="caption latin truncate">{getModel(resolve(a.model)).name}</span>
              </span>
              {a.id === agent.id && <Check size={15} />}
            </button>
          ))}
          {!list.length && <div className="empty">没有找到助理</div>}
        </div>
        <button
          className="menu-item add-peer"
          onClick={() => {
            set(false);
            add(true);
          }}
        >
          <Plus size={16} />
          添加助理
        </button>
      </Popover>
      {adding && (
        <EditAssistant
          initial={{
            id: "",
            icon: "jade",
            name: "",
            web: false,
            description: "",
            example: "writing",
            tools: [],
          }}
          close={() => add(false)}
        />
      )}
    </>
  );
}
const commands = [
  ["chat", "开启新话题", MessageSquarePlus],
  ["search", "搜索", Search],
  ["skills", "技能", Layers],
] as const;

export function AgentNavigation({
  agent,
  children,
  small,
}: {
  agent: Assistant;
  children: ReactNode;
  small: boolean;
}) {
  const [expanded, toggle] = useState(true);
  const section = useView((s) => s.section);
  const count = useChat((s) => s.threads.filter((t) => t.assistant === agent.id).length);
  return (
    <div className={"sidebar-inner agent-navigation" + (small ? " is-rail" : "")}>
      <div className="row agent-rail-heading">
        <IconButton icon={ChevronLeft} label="返回首页" size={14} onClick={goHome} />
        {!small && <AgentSwitch agent={agent} />}
        {!small && <div className="flex-one" />}
        <IconButton
          icon={Settings}
          label="助理设置"
          size={15}
          active={section === "profile"}
          onClick={() => ui.section("profile")}
        />
      </div>
      <nav className="sidebar-nav">
        {commands.map(([key, name, Icon]) => (
          <Hint label={small ? name : null} side="right" key={key}>
            <button
              className="nav-link"
              aria-label={name}
              aria-current={section === key && key !== "chat" ? "page" : undefined}
              onClick={() => {
                if (key === "chat") newThread();
                else if (key === "search") ui.show({ type: "search" });
                else ui.section(key);
              }}
            >
              <span className="nav-glyph">
                <Icon size={16} />
              </span>
              {!small && name}
            </button>
          </Hint>
        ))}
      </nav>
      <div className="history">
        {!small && (
          <section className="session-group topic-group">
            <button
              className="group-label"
              aria-expanded={expanded}
              onClick={() => toggle(!expanded)}
            >
              话题 <ChevronDown size={12} />
              <span className="group-count">{count}</span>
            </button>
            {expanded && (
              <>
                {children}
                <button className="session-open add-assistant" onClick={newThread}>
                  <span className="nav-glyph">
                    <Plus size={15} />
                  </span>
                  开启新话题
                </button>
              </>
            )}
          </section>
        )}
      </div>
      <SidebarFooter />
    </div>
  );
}
