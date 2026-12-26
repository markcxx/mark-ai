import { useSkills } from "@/stores/skills";
import { requireAccount } from "@/stores/runtime";
import { useLabels } from "@/hooks/useLabels";
import { useState } from "react";
import {
  Box,
  ChevronDown,
  ArrowUpRight,
  Blocks,
  Check,
  BookOpenText,
  Lightbulb,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { getModel, getExample, tools } from "@/data/catalog";
import { IconButton, Popover, Segments } from "@/components/ui/Controls";
import { Peek } from "@/components/ui/Peek";
import { currentOptions, setOptions, toggleTool, useChat } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";

function ToolMenu() {
  const [tab, setTab] = useState<"all" | "active">("all");
  const [query, setQuery] = useState("");
  const opts = useChat(currentOptions),
    model = getModel(opts.modelId);
  const available = !model.image;
  const installed = useSettings((p) => p.installed);
  const personal = useSkills((s) => s.items);
  const custom = personal.filter(
    (k) =>
      (tab === "all" || opts.personal?.includes(k.id)) &&
      (k.name + k.command + k.description).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const choices = tools.filter(
    (t) =>
      installed.includes(t.id) &&
      t.id !== "web" &&
      (tab === "all" || opts.tools.includes(t.id)) &&
      (t.id + t.name + t.description).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const count = opts.tools.length + personal.filter((k) => opts.personal?.includes(k.id)).length;
  const all = count > 0;
  const common = installed.filter((id) => id !== "web" && id !== "draw");
  return (
    <>
      {available ? (
        <>
          <div className="tool-menu-head">
            <label className="row">
              <Search size={15} />
              <input
                className="flex-one"
                autoFocus
                placeholder="搜索对话技能"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && <IconButton label="清除搜索" icon={X} onClick={() => setQuery("")} />}
            </label>
            <Segments
              label="筛选工具"
              items={[
                ["all", "全部"],
                ["active", "已开启 · " + count],
              ]}
              value={tab}
              onChange={setTab}
            />
          </div>
          <div className="tool-list">
            {custom.length > 0 && <div className="menu-label">我的技能</div>}
            {custom.map((skill) => {
              const selected = opts.personal ?? [];
              const checked = selected.includes(skill.id);
              return (
                <button
                  key={skill.id}
                  role="switch"
                  aria-checked={checked}
                  aria-label={skill.name}
                  className="tool-option"
                  onClick={() =>
                    setOptions({
                      personal: checked
                        ? selected.filter((id) => id !== skill.id)
                        : [...selected, skill.id],
                    })
                  }
                >
                  <BookOpenText size={17} />
                  <span className="flex-one truncate">{skill.name}</span>
                  <span className="skill-shortcut truncate">/{skill.command}</span>
                  <span className="tool-check">{checked && <Check size={12} />}</span>
                </button>
              );
            })}
            {custom.length > 0 && choices.length > 0 && <div className="menu-label">内置技能</div>}
            {choices.map((tool) => {
              const checked = opts.tools.includes(tool.id);
              return (
                <Peek
                  key={tool.id}
                  side="right"
                  offset={13}
                  trigger={
                    <button
                      role="switch"
                      aria-checked={checked}
                      aria-label={tool.name}
                      className="tool-option"
                      onClick={() => toggleTool(tool.id)}
                    >
                      <tool.icon size={17} />
                      <span className="flex-one truncate">{tool.name}</span>
                      <span className="skill-shortcut">/{tool.id}</span>
                      <span className="tool-check">{checked && <Check size={12} />}</span>
                    </button>
                  }
                >
                  <div className="tool-description">
                    <div className="row">
                      <tool.icon size={18} />
                      <b>{tool.name}</b>
                    </div>
                    <p>{tool.description}</p>
                    <span className="caption">试试这样问</span>
                    <p>{getExample(tool.example).prompt}</p>
                  </div>
                </Peek>
              );
            })}
            {!choices.length && !custom.length && (
              <div className="empty">
                {query
                  ? "没有匹配的技能"
                  : tab === "active"
                    ? "没有正在使用的技能"
                    : "还没有安装任何技能"}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="tool-unavailable">
          <Lightbulb size={21} />
          <p>此模型不支持工具调用。</p>
          <button className="link row" onClick={() => ui.navigate("models")}>
            切换模型
            <ArrowUpRight size={13} />
          </button>
        </div>
      )}
      <div className="tool-menu-foot">
        <button className="plain-btn" onClick={() => ui.navigate("tools")}>
          <Settings2 size={15} />
          技能中心
        </button>
        {available && (all || common.length > 0) && (
          <button
            className="plain-btn"
            onClick={() =>
              requireAccount() && setOptions(all ? { tools: [], personal: [] } : { tools: common })
            }
          >
            {all ? "全部关闭" : "加载通用技能"}
          </button>
        )}
      </div>
    </>
  );
}
export function Options({ minimal = false }: { minimal?: boolean }) {
  const label = useLabels();
  const opts = useChat(currentOptions);
  const available = !getModel(opts.modelId).image;
  const custom = useSkills((s) => s.items.filter((k) => opts.personal?.includes(k.id)).length);
  const count = available ? opts.tools.length + custom : 0;
  return (
    <>
      <Popover
        side="top"
        className="tool-pop"
        hint="对话技能"
        trigger={
          <button
            className="plain-btn tool-toggle"
            aria-label={"对话技能，已启用 " + count + " 个"}
          >
            {minimal ? (
              <>
                <Box size={14} />
                <span className="tools-name">{label("技能")}</span>
                <ChevronDown size={12} />
              </>
            ) : (
              <>
                <Blocks size={17} />
                {count > 0 && <span>{count}</span>}
              </>
            )}
          </button>
        }
      >
        <ToolMenu />
      </Popover>
    </>
  );
}
