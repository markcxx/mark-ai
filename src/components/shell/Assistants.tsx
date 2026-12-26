import { useLabels } from "@/hooks/useLabels";
import { useState } from "react";
import { ChevronDown, Ellipsis, Pencil, Plus, SquarePen, Trash2 } from "lucide-react";
import { Portrait } from "@/components/agents/Portrait";
import { EditAssistant } from "@/components/agents/AssistantEditor";
import { useAssistants, type Assistant } from "@/stores/assistants";
import { beginTopic, goHome, useChat } from "@/stores/chat";
import { requireAccount, useRuntime } from "@/stores/runtime";
import { ui } from "@/stores/ui";
import { Hint, IconButton, Menu, MenuItem } from "@/components/ui/Controls";

export function Assistants() {
  const label = useLabels();
  const [expanded, show] = useState(true);
  const [draft, edit] = useState<Assistant | null>(null);
  const items = useAssistants((s) => s.items);
  const actor = useRuntime((s) => s.actor);
  const active = useChat((s) => (s.activeId === "new" ? s.assistant : undefined));
  function start(a: Assistant) {
    beginTopic(a.id, false);
  }
  return (
    <section className="session-group assistant-group">
      <button className="group-label" aria-expanded={expanded} onClick={() => show(!expanded)}>
        {label("助理")}
        <ChevronDown size={12} />
      </button>
      {expanded &&
        items.map((a) => (
          <div
            className={"session-row" + (active === a.id && a.id !== "mark" ? " chosen" : "")}
            key={a.id}
          >
            <Hint label={a.description} side="right">
              <button
                className="session-open"
                aria-label={"与" + a.name + "新对话"}
                onClick={() => start(a)}
              >
                <span className="nav-glyph">
                  <Portrait icon={a.icon} size={20} />
                </span>
                <span className="truncate">{a.name}</span>
              </button>
            </Hint>
            {actor && a.id !== "mark" && (
              <Menu
                trigger={
                  <IconButton
                    className="session-more"
                    label={a.name + "的设置"}
                    icon={Ellipsis}
                    size={15}
                  />
                }
              >
                <MenuItem icon={SquarePen} onSelect={() => start(a)}>
                  发起对话
                </MenuItem>
                <MenuItem icon={Pencil} onSelect={() => edit(a)}>
                  编辑助理
                </MenuItem>
                <MenuItem
                  icon={Trash2}
                  danger
                  onSelect={() =>
                    ui.show({
                      type: "confirm",
                      title: "移除助理？",
                      detail: "已创建的对话会保留。",
                      action: "移除",
                      onConfirm: () => {
                        useAssistants.setState({ items: items.filter((t) => t.id !== a.id) });
                        if (active === a.id) goHome();
                      },
                    })
                  }
                >
                  移除助理
                </MenuItem>
              </Menu>
            )}
          </div>
        ))}
      {expanded && (
        <button
          className="session-open add-assistant"
          onClick={() =>
            requireAccount() &&
            edit({
              id: "",
              icon: "fox",
              description: "",
              web: false,
              name: "",
              tools: [],
              example: "writing",
            })
          }
        >
          <span className="nav-glyph">
            <Plus size={15} />
          </span>
          {label("添加助理")}
        </button>
      )}
      {draft && <EditAssistant initial={draft} close={() => edit(null)} />}
    </section>
  );
}
