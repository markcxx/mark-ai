import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  MessageSquarePlus,
  Plus,
  Search,
  Settings2,
  Blocks,
} from "lucide-react";
import { useCurrentAgent } from "@/hooks/useAgentWorkspace";
import { type Assistant } from "@/stores/assistants";
import { newThread, openThread, setOptions, useChat, installTool } from "@/stores/chat";
import { openSettings } from "@/stores/studio";
import { ui, useView } from "@/stores/ui";
import { useSkills } from "@/stores/skills";
import { useSettings } from "@/stores/settings";
import { dateLabel, timeLabel } from "@/lib/actions";
import { getExample, tools } from "@/data/catalog";
import { IconButton, Toggle } from "@/components/ui/Controls";
import { Avatar } from "@/components/ui/Identity";
import { FilterInput } from "@/components/studio/SplitView";
import { Section } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { MobileMenu } from "@/components/shell/Header";
import { Portrait } from "./Portrait";
import { AgentProfile, editAgent, tryPrompt } from "./AgentProfile";
import "@/styles/studio.css";
import "@/styles/preference.css";
import "@/styles/agent-pages.css";

function Topics({ agent }: { agent: Assistant }) {
  const [query, search] = useState("");
  const threads = useChat((s) => s.threads);
  const items = threads
    .filter(
      (t) =>
        t.assistant === agent.id &&
        (t.title + t.turns.map((turn) => turn.prompt).join(" "))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .toSorted((a, b) => b.updatedAt - a.updatedAt);
  return (
    <>
      <div className="row agent-list-filter">
        <FilterInput label="搜索此助理的话题" value={query} change={search} />
        <button className="btn primary" onClick={newThread}>
          <Plus />
          新话题
        </button>
      </div>
      <Section title={"话题 · " + items.length}>
        {items.map((item) => (
          <button key={item.id} className="topic-result row" onClick={() => openThread(item.id)}>
            <MessageSquare size={16} />
            <span className="flex-one">
              <strong className="truncate">{item.title}</strong>
              <span className="caption truncate">{item.turns.at(-1)?.prompt}</span>
            </span>
            <span className="caption">
              {dateLabel(item.updatedAt)} {timeLabel(item.updatedAt)}
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
        {!items.length && (
          <div className="empty">
            {query ? <Search /> : <MessageSquarePlus />}
            {query ? "没有匹配的话题" : "还没有和" + agent.name + "聊过天"}
            <button className="link" onClick={query ? () => search("") : newThread}>
              {query ? "清空搜索" : "开启第一个话题"}
            </button>
          </div>
        )}
      </Section>
    </>
  );
}

function AgentSkills({ agent }: { agent: Assistant }) {
  const [query, search] = useState("");
  const enabled = [
    ...(agent.tools ?? []).filter((k) => k !== "web"),
    ...(agent.web ? ["web" as const] : []),
  ];
  const installed = useSettings((s) => s.installed);
  const personal = useSkills((s) => s.items);
  const matches = personal.filter((k) =>
    [k.name, k.command, k.description].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const filtered = tools.filter((t) =>
    (t.name + t.category + t.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="row agent-list-filter">
        <FilterInput value={query} change={search} label="搜索技能" />
        <button className="btn" onClick={() => openSettings("tools")}>
          <Settings2 />
          技能设置
        </button>
      </div>
      {matches.length > 0 && (
        <Section title={"我的技能 · " + matches.length}>
          {matches.map((skill) => (
            <RecordRow
              key={skill.id}
              icon={Blocks}
              title={skill.name}
              description={["/" + skill.command, skill.description].filter(Boolean).join(" · ")}
            >
              <Toggle
                label={"启用" + skill.name}
                value={!!agent.personal?.includes(skill.id)}
                onChange={(checked) => {
                  const current = agent.personal ?? [];
                  const personal = checked
                    ? [...current, skill.id]
                    : current.filter((id) => id !== skill.id);
                  editAgent(agent, { personal });
                  setOptions({ personal });
                }}
              />
            </RecordRow>
          ))}
        </Section>
      )}
      {[true, false].map((on) => {
        const list = filtered.filter(
          (t) => (enabled.includes(t.id) && installed.includes(t.id)) === on,
        );
        return (
          list.length > 0 && (
            <Section key={Number(on)} title={(on ? "已启用" : "可用技能") + " · " + list.length}>
              {list.map((tool) => (
                <RecordRow
                  key={tool.id}
                  title={tool.name}
                  icon={tool.icon}
                  description={tool.description}
                >
                  {on && (
                    <button
                      className="btn sm"
                      onClick={() =>
                        tryPrompt(agent, getExample(tool.example).prompt, tool.example)
                      }
                    >
                      试用
                    </button>
                  )}
                  {!installed.includes(tool.id) ? (
                    <button className="btn sm" onClick={() => installTool(tool.id, true)}>
                      安装
                    </button>
                  ) : (
                    <Toggle
                      label={"启用" + tool.name}
                      value={on}
                      onChange={(checked) => {
                        if (tool.id === "web") {
                          editAgent(agent, { web: checked });
                          setOptions({ web: checked });
                          return;
                        }
                        const next = checked
                          ? [...enabled, tool.id]
                          : enabled.filter((id) => id !== tool.id);
                        editAgent(agent, { tools: next.filter((k) => k !== "web") });
                        setOptions({
                          tools: next.filter((id) => id !== "web" && installed.includes(id)),
                        });
                      }}
                    />
                  )}
                </RecordRow>
              ))}
            </Section>
          )
        );
      })}
      {!filtered.length && !matches.length && (
        <div className="empty">
          没有匹配的技能
          <button className="link" onClick={() => search("")}>
            显示全部
          </button>
        </div>
      )}
    </>
  );
}

const titles = {
  profile: "助理设置",
  skills: "技能",
  topics: "全部话题",
  chat: "新话题",
};
export default function AgentWorkspace() {
  const section = useView((s) => s.section);
  const agent = useCurrentAgent();
  return (
    <div className="studio settings agent-page">
      <header className="topbar">
        <MobileMenu />
        <IconButton label="返回对话" icon={ChevronLeft} onClick={() => ui.section("chat")} />
        {agent ? <Portrait icon={agent.icon} size={22} /> : <Avatar size={22} />}
        <span className="truncate">{agent?.name ?? "工作台"}</span>
        <ChevronRight size={12} />
        <strong>{titles[section]}</strong>
        <div className="flex-one" />
        <button className="plain-btn" onClick={newThread}>
          <MessageSquarePlus size={15} />
          新话题
        </button>
      </header>
      <div className="studio-scroll" key={(agent?.id ?? "global") + section}>
        <div className="studio-inner">
          {agent &&
            (section === "profile" ? (
              <AgentProfile agent={agent} />
            ) : section === "topics" ? (
              <Topics agent={agent} />
            ) : (
              <AgentSkills agent={agent} />
            ))}
        </div>
      </div>
    </div>
  );
}
