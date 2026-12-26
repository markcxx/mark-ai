import { useState } from "react";
import { ArrowUpRight, Compass, Sparkles } from "lucide-react";
import { useAssistants } from "@/stores/assistants";
import { beginTopic } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { Portrait } from "@/components/agents/Portrait";
import { Divider, Popover } from "@/components/ui/Controls";
import "@/styles/guide.css";

export function WorkspaceGuide({ right = false }: { right?: boolean }) {
  const [open, show] = useState(false);
  const assistants = useAssistants((s) => s.items);
  const action = (next: () => void) => {
    show(false);
    next();
  };
  return (
    <Popover
      open={open}
      onOpenChange={show}
      side="bottom"
      align={right ? "end" : "start"}
      offset={8}
      hint="找助理与快捷提问"
      className="guide-choices"
      trigger={
        <button
          className={"workspace-guide " + (right ? "guide-right" : "guide-left")}
          aria-label="小浣熊 · 找助理或快捷提问"
        >
          <img src="/media/guide.webp" alt="小浣熊" draggable={false} />
        </button>
      }
    >
      <div className="guide-intro">
        <strong>想一起做点什么？</strong>
        <span>选一位助理，开启专属话题</span>
      </div>
      <div className="guide-list">
        {assistants.map((agent) => (
          <button className="row" key={agent.id} onClick={() => action(() => beginTopic(agent.id))}>
            <Portrait icon={agent.icon} size={32} />
            <span className="flex-one">
              <b className="truncate">{agent.name}</b>
              <small className="truncate">{agent.description}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
      <Divider />
      <button className="menu-item" onClick={() => action(() => ui.show({ type: "examples" }))}>
        <Compass size={16} />
        快捷提问
      </button>
      <button className="menu-item" onClick={() => action(() => ui.navigate("tools"))}>
        <Sparkles size={16} />
        浏览技能
      </button>
    </Popover>
  );
}
