import { useState } from "react";
import {
  Blocks,
  ChevronDown,
  Ellipsis,
  LayoutGrid,
  MessageSquarePlus,
  PanelRight,
  Settings,
} from "lucide-react";
import { getModel } from "@/data/catalog";
import { type Assistant, updateAssistant } from "@/stores/assistants";
import { currentOptions, newThread, setDraft, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { Hint, IconButton, Menu, MenuItem, Popover } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { Composer } from "@/components/chat/composer/Composer";
import { ContextUsage } from "@/components/chat/composer/ContextUsage";
import { MobileMenu } from "@/components/shell/Header";
import { Portrait } from "./Portrait";
import "@/styles/agents.css";

export function AgentFooter({ agent }: { agent: Assistant }) {
  const options = useChat(currentOptions);
  const approval = agent.approval ?? "inherit";
  const access = [
    ["inherit", "跟随技能设置"],
    ["ask", "手动批准"],
    ["auto", "自动批准"],
  ] as const;
  return (
    <div className="agent-composer-info row">
      <button
        className="plain-btn row"
        onClick={() => ui.section("skills")}
        aria-label="管理助理技能"
      >
        <Blocks size={14} />
        <span className="truncate">
          已加载{" "}
          {
            new Set([
              ...options.tools,
              ...(options.personal || []),
              ...(options.web ? ["web"] : []),
            ]).size
          }{" "}
          项技能
        </span>
      </button>
      <div className="flex-one" />
      <div className="agent-usage row">
        <ContextUsage />
        <span>
          {getModel(options.modelId).image ? "绘图" : getModel(options.modelId).context + "K"}
        </span>
      </div>
      <Menu
        side="top"
        trigger={
          <button className="plain-btn row" aria-label="技能审批方式">
            {access.find(([id]) => id === approval)?.[1]}
            <ChevronDown size={13} />
          </button>
        }
      >
        <div className="menu-label">此助理的技能执行权限</div>
        {access.map(([id, name]) => (
          <MenuItem
            key={id}
            checked={approval === id}
            onSelect={() => updateAssistant(agent.id, { approval: id })}
          >
            {name}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}

export function AgentHeading({ agent }: { agent: Assistant }) {
  const [show, toggle] = useState(false);
  return (
    <header className="topbar agent-heading">
      <MobileMenu />
      <span className="title-sm">新话题</span>
      <Menu trigger={<IconButton icon={Ellipsis} label="话题操作" size={16} />} align="start">
        <MenuItem icon={MessageSquarePlus} onSelect={newThread}>
          开启新话题
        </MenuItem>
        <MenuItem icon={Settings} onSelect={() => ui.section("profile")}>
          助理设置
        </MenuItem>
        <MenuItem icon={Blocks} onSelect={() => ui.section("skills")}>
          管理技能
        </MenuItem>
      </Menu>
      <div className="top-actions">
        <Popover
          className="agent-summary"
          align="end"
          open={show}
          onOpenChange={toggle}
          trigger={<IconButton icon={LayoutGrid} label="助理概览" size={16} />}
        >
          <div className="row">
            <Portrait icon={agent.icon} size={32} />
            <strong>{agent.name}</strong>
          </div>
          <p className="caption">{agent.description}</p>
          <button className="menu-item" onClick={() => ui.section("profile")}>
            <Settings size={15} />
            助理配置
          </button>
          <button className="menu-item" onClick={() => ui.section("skills")}>
            <Blocks size={15} />
            常用技能
          </button>
        </Popover>
        <IconButton
          icon={PanelRight}
          label="查看全部话题"
          size={16}
          onClick={() => ui.section("topics")}
        />
      </div>
    </header>
  );
}

export function AgentWelcome({ agent }: { agent: Assistant }) {
  const modelId = useChat((s) => currentOptions(s).modelId);
  return (
    <div className="agent-home">
      <div className="agent-new">
        <div className="agent-intro">
          <Hint label="编辑助理资料" side="right">
            <button
              className="agent-profile-link"
              onClick={() => ui.section("profile")}
              aria-label="编辑助理资料"
            >
              <Portrait icon={agent.icon} size={64} />
            </button>
          </Hint>
          <div className="row">
            <h1>{agent.name}</h1>
            <button className="agent-model row" onClick={() => ui.section("profile")}>
              <ModelIcon id={modelId} size={14} />
              {getModel(modelId).name}
            </button>
          </div>
          <p>
            你好，我是 <b>{agent.name}</b>。{agent.opening || agent.description}
          </p>
          {agent.questions?.length ? (
            <div className="row opening-questions">
              {agent.questions.map((q) => (
                <button
                  onClick={() => {
                    setDraft({ text: q, example: undefined });
                    ui.focus();
                  }}
                  key={q}
                >
                  {q}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <Composer agentHome key={agent.id} />
        <AgentFooter agent={agent} />
      </div>
    </div>
  );
}
