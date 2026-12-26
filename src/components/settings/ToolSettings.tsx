import { useStudio } from "@/stores/studio";
import { toolFields } from "@/components/studio/search";
import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  CirclePlay,
  Download,
  Ellipsis,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { FilterInput, SplitView } from "@/components/studio/SplitView";
import { BadgeText, TextTabs } from "@/components/studio/Elements";
import { IconButton, Menu, MenuItem, Picker, Segments, Toggle } from "@/components/ui/Controls";
import { getExample, tools, type Tool } from "@/data/catalog";
import { useSettings, setPrefs } from "@/stores/settings";
import { leaveStudio } from "@/stores/studio";
import { setGeneration, useGeneration } from "@/stores/generation";
import { installTool, tryExample } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { Row } from "./Rows";
import "@/styles/tool-settings.css";

import { skillOptions as configs, skillColors } from "@/data/skillOptions";
import { SkillPreview } from "./SkillPreview";
import { useSkills, type PersonalSkill } from "@/stores/skills";
import { BookOpenText, Plus, PenLine } from "lucide-react";
import { SkillEditor } from "@/components/library/PersonalSkills";
import { copy } from "@/lib/actions";
function SkillInfo({ tool }: { tool: Tool }) {
  const { id, name, icon: Icon, example } = tool;
  const [tab, select] = useState(() =>
    useStudio.getState().route?.target === "执行前确认" ? "access" : "options",
  );
  const s = useSettings();
  const { customTools, toolHints, toolBehavior, toolTimeout } = useGeneration();
  const installed = s.installed.includes(id);
  const [label, views, access] = configs[id];
  const style = customTools[id] ?? views[0];
  function reset() {
    setGeneration({
      toolBehavior: { ...toolBehavior, [id]: "default" },
      customTools: { ...customTools, [id]: views[0] },
      toolHints: { ...toolHints, [id]: "" },
    });
    toast.success("已恢复技能默认设置");
  }
  return (
    <div className={"skill-info tone-" + skillColors[id]}>
      <div className="row skill-title">
        <span className="record-icon">
          <Icon size={24} />
        </span>
        <div className="flex-one">
          <h2>{name}</h2>
          <div className="caption row">
            <button
              className="command-name"
              aria-label="复制技能指令"
              onClick={() => copy("/" + id)}
            >
              /{id}
            </button>{" "}
            {tool.category} · 内置技能
          </div>
        </div>
        <button
          className={"btn " + (installed ? "" : "primary")}
          onClick={() => {
            if (installed) {
              leaveStudio();
              tryExample(example);
            } else installTool(id, true);
          }}
        >
          {installed ? <CirclePlay /> : <Download />}
          {installed ? "填入提问" : "安装"}
        </button>
        <Menu trigger={<IconButton label="技能选项" icon={Ellipsis} />}>
          <MenuItem icon={RotateCcw} onSelect={reset}>
            重置配置
          </MenuItem>
          {installed && (
            <MenuItem
              icon={Trash2}
              danger
              onSelect={() =>
                ui.show({
                  type: "confirm",
                  title: "移除" + name + "？",
                  detail: "已生成的结果会保留，所有对话都会停用这项技能。",
                  action: "移除技能",
                  onConfirm: () => installTool(id, false),
                })
              }
            >
              移除技能
            </MenuItem>
          )}
        </Menu>
      </div>
      <p className="skill-summary">{tool.description}</p>
      <TextTabs
        label="技能详情"
        value={tab}
        onChange={select}
        options={[
          ["options", "技能配置"],
          ["access", "权限与范围"],
          ["examples", "用法示例"],
        ]}
      />
      {tab === "options" ? (
        <>
          <Row
            title="新对话默认开启"
            help={installed ? "不会影响已经创建的对话" : "请先安装此技能"}
          >
            <Toggle
              label="新对话默认开启"
              value={installed && (id === "web" ? s.defaultSearch : s.defaultTools.includes(id))}
              disabled={!installed}
              onChange={(v) =>
                id === "web"
                  ? setPrefs({ defaultSearch: v })
                  : setPrefs({
                      defaultTools: v
                        ? [...s.defaultTools, id]
                        : s.defaultTools.filter((k) => id !== k),
                    })
              }
            />
          </Row>
          <Row title={label}>
            <Segments
              label={label}
              items={views.map((v) => [v, v])}
              value={style}
              onChange={(value) => setGeneration({ customTools: { ...customTools, [id]: value } })}
            />
          </Row>
          <SkillPreview id={id} style={style} />
          <Row stack title="技能使用说明" help="为助手补充何时使用这个技能、如何呈现结果">
            <textarea
              className="field"
              rows={3}
              maxLength={2000}
              value={toolHints[id] ?? ""}
              onChange={(e) => setGeneration({ toolHints: { ...toolHints, [id]: e.target.value } })}
              aria-label="技能使用说明"
              placeholder={access}
            />
          </Row>
        </>
      ) : tab === "access" ? (
        <>
          {["web", "draw", "chart", "canvas", "calculator"].includes(id) ? (
            <Row title="执行前确认" help="确认后才会执行匹配的技能函数">
              <Segments
                label="执行前确认"
                items={[
                  ["default", "默认"],
                  ["ask", "每次询问"],
                  ["auto", "自动"],
                ]}
                value={toolBehavior[id] ?? "default"}
                onChange={(mode) =>
                  setGeneration({ toolBehavior: { ...toolBehavior, [id]: mode } })
                }
              />
            </Row>
          ) : (
            <Row title="运行方式" help="向本次对话中的模型提供写作或输出格式要求，不调用外部函数">
              <BadgeText>提示词</BadgeText>
            </Row>
          )}
          {["web", "draw"].includes(id) && (
            <Row title="执行超时上限" help="技能单次执行超过该时长将自动终止并反馈给模型">
              <Picker
                label="执行超时上限"
                value={toolTimeout}
                items={[
                  ["15", "15 秒"],
                  ["30", "30 秒"],
                  ["60", "60 秒"],
                  ["180", "180 秒"],
                ]}
                onChange={(v) => setGeneration({ toolTimeout: v })}
              />
            </Row>
          )}
          <Row title="数据来源" help={access}>
            <BadgeText>当前对话</BadgeText>
          </Row>
        </>
      ) : (
        <>
          <Row stack title="示例提问">
            <button
              className="skill-prompt row"
              onClick={() => {
                leaveStudio();
                tryExample(example, false);
              }}
            >
              {getExample(example).prompt}
              <ArrowUpRight size={15} />
            </button>
          </Row>
        </>
      )}
    </div>
  );
}

export function ToolSettings() {
  const [query, search] = useState("");
  const personal = useSkills((s) => s.items);
  const [editing, edit] = useState<PersonalSkill | null>(null);
  const [personalId, pickPersonal] = useState("");
  const custom = personal.find((k) => k.id === personalId);
  const [current, pick] = useState(
    () =>
      tools.find((t) => t.id === toolFields[useStudio.getState().route?.target ?? ""]) ?? tools[1],
  );
  const installed = useSettings((s) => s.installed);
  const match = tools.filter((t) =>
    (t.name + t.id + t.description).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <SplitView
      title="切换技能"
      current={custom?.name ?? current.name}
      list={(close) => (
        <>
          <div className="row split-search">
            <FilterInput label="搜索技能" value={query} change={search} />
            <IconButton
              label="新建技能"
              icon={Plus}
              onClick={() =>
                edit({
                  id: crypto.randomUUID(),
                  command: "",
                  name: "",
                  description: "",
                  prompt: "",
                })
              }
            />
            <IconButton
              label="前往技能中心"
              icon={ArrowUpRight}
              onClick={() => {
                leaveStudio();
                ui.navigate("tools");
              }}
            />
          </div>
          <div className="split-list">
            {!!personal.length && (
              <section>
                <h3 className="split-group row">
                  我的技能<span>{personal.length}</span>
                </h3>
                {personal
                  .filter((k) =>
                    (k.name + k.command + k.description)
                      .toLowerCase()
                      .includes(query.toLowerCase().trim()),
                  )
                  .map((k) => (
                    <button
                      className="row split-item"
                      key={k.id}
                      aria-pressed={custom?.id === k.id}
                      onClick={() => {
                        pickPersonal(k.id);
                        close();
                      }}
                    >
                      <BookOpenText size={17} />
                      <span className="flex-one truncate">{k.name}</span>
                      <span className="caption truncate">/{k.command}</span>
                    </button>
                  ))}
              </section>
            )}
            {["已安装", "未安装"].map((name, i) => {
              const items = match.filter((t) => installed.includes(t.id) === (i === 0));
              return (
                items.length > 0 && (
                  <section key={name}>
                    <h3 className="split-group row">
                      {name}
                      <span>{items.length}</span>
                    </h3>
                    {items.map((t) => (
                      <button
                        className="row split-item"
                        key={t.id}
                        aria-pressed={!custom && current.id === t.id}
                        onClick={() => {
                          pickPersonal("");
                          pick(t);
                          close();
                        }}
                      >
                        <span className={"skill-list-icon tone-" + skillColors[t.id]}>
                          <t.icon size={16} />
                        </span>
                        <span className="flex-one">{t.name}</span>
                        <span className="caption skill-key">/{t.id}</span>
                        {!custom && t.id === current.id && <Check size={14} />}
                      </button>
                    ))}
                  </section>
                )
              );
            })}
            {!match.length && <div className="empty">没有匹配的技能</div>}
          </div>
        </>
      )}
    >
      {custom ? (
        <div className="skill-info tone-indigo">
          <div className="row skill-title">
            <span className="record-icon">
              <BookOpenText size={23} />
            </span>
            <div className="flex-one">
              <h2 className="truncate">{custom.name}</h2>
              <button
                className="command-name"
                aria-label="复制技能指令"
                onClick={() => copy("/" + custom.command)}
              >
                /{custom.command}
              </button>
            </div>
            <button className="btn" onClick={() => edit(custom)}>
              <PenLine size={15} />
              编辑
            </button>
          </div>
          <p className="skill-summary">
            {custom.description || "在对话中输入 /" + custom.command + " 启用此技能。"}
          </p>
          <Row title="运行方式" help="仅向当前对话的模型发送以下指令，不执行外部脚本。">
            <BadgeText>个人技能</BadgeText>
          </Row>
          <Row stack title="技能指令">
            <div className="instruction-copy">{custom.prompt}</div>
          </Row>
        </div>
      ) : (
        <SkillInfo tool={current} key={current.id} />
      )}
      {editing && (
        <SkillEditor
          item={editing}
          close={() => {
            if (useSkills.getState().items.some((k) => k.id === editing.id))
              pickPersonal(editing.id);
            edit(null);
          }}
        />
      )}
    </SplitView>
  );
}
