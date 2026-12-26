import { PersonalSkills } from "./PersonalSkills";
import { useState } from "react";
import { ChevronDown, CirclePlay, Ellipsis, Plug, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { getExample, getModel, tools, type Tool } from "@/data/catalog";
import { Toggle, Menu, MenuItem, IconButton } from "@/components/ui/Controls";
import { currentOptions, installTool, toggleTool, tryExample, useChat } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { Filters } from "./Filters";

function ToolRow({
  tool,
  installed,
  enabled,
  available,
}: {
  tool: Tool;
  installed: boolean;
  enabled: boolean;
  available: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  function remove() {
    ui.show({
      type: "confirm",
      title: "移除" + tool.name + "？",
      detail: "此工具会从所有对话的可用工具中移除。已经生成的内容会保留。",
      action: "移除工具",
      onConfirm: () => {
        installTool(tool.id, false);
        toast.success("已移除" + tool.name);
      },
    });
  }
  return (
    <article className="tool-row">
      <div className="library-line">
        <button
          className="library-entry"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="tool-mark">
            <tool.icon size={21} />
          </span>
          <span className="flex-one">
            <span className="row">
              <b>{tool.name}</b>
              <span className="caption">{tool.category}</span>
              <ChevronDown size={13} className="disclose muted" />
            </span>
            <span className="item-subtitle">{tool.description}</span>
          </span>
        </button>
        <div className="row tool-commands">
          {installed ? (
            <>
              <Toggle
                label={"当前对话启用" + tool.name}
                value={enabled && available}
                disabled={!available}
                onChange={() => toggleTool(tool.id)}
              />
              <Menu trigger={<IconButton icon={Ellipsis} label={tool.name + "的操作"} />}>
                <MenuItem icon={CirclePlay} onSelect={() => tryExample(tool.example)}>
                  填入提问
                </MenuItem>
                <MenuItem icon={Trash2} danger onSelect={remove}>
                  移除工具
                </MenuItem>
              </Menu>
            </>
          ) : (
            <button
              className="btn sm"
              onClick={() => {
                installTool(tool.id, true);
                toast.success("已安装" + tool.name);
              }}
            >
              <Plus />
              安装
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="tool-sample">
          <div className="flex-one">
            <span className="caption">试试这样提问</span>
            <p>{getExample(tool.example).prompt}</p>
          </div>
          <button className="btn sm" onClick={() => tryExample(tool.example)}>
            <CirclePlay />
            {installed ? "填入提问" : "添加并使用"}
          </button>
        </div>
      )}
    </article>
  );
}
export function Tools({ query }: { query: string }) {
  const installed = useSettings((p) => p.installed);
  const opts = useChat(currentOptions);
  const model = getModel(opts.modelId);
  const available = model.features.includes("工具");
  const [tab, setTab] = useState("全部");
  const items = tools.filter(
    (t) =>
      (tab === "全部" || (tab === "已安装" && installed.includes(t.id)) || t.category === tab) &&
      (t.name + t.description + t.id).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <Filters value={tab} items={["全部", "已安装", "分析", "效率", "创作"]} change={setTab} />
      {(tab === "全部" || tab === "已安装") && <PersonalSkills query={query} />}
      <div className="library-notice">
        <Plug size={15} />
        {available ? (
          <span>当前对话已开启 {opts.tools.length} 个工具。切换开关仅影响此对话。</span>
        ) : (
          <span>
            {model.name} 暂不支持工具。{" "}
            <button className="link" onClick={() => ui.navigate("models")}>
              切换模型
            </button>
          </span>
        )}
      </div>
      {items.map((t) => (
        <ToolRow
          key={t.id}
          tool={t}
          installed={installed.includes(t.id)}
          enabled={t.id === "web" ? opts.web : opts.tools.includes(t.id)}
          available={available}
        />
      ))}
      {!items.length && <div className="empty">没有匹配的工具</div>}
    </>
  );
}
