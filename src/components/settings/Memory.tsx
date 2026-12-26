import { useState } from "react";
import {
  Brain,
  BriefcaseBusiness,
  Download,
  GraduationCap,
  NotebookText,
  PenLine,
  Trash2,
  UserRound,
} from "lucide-react";
import { useAssistants } from "@/stores/assistants";
import { useChat } from "@/stores/chat";
import { toast } from "sonner";
import {
  type Memory,
  dropMemory,
  memoryKinds,
  saveMemory,
  selectMemory,
  useMemories,
} from "@/stores/memories";
import { setPrefs, useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { uid } from "@/lib/id";
import { download } from "@/lib/actions";
import { IconButton, ModalFrame, Picker, Segments, Toggle } from "@/components/ui/Controls";
import { BadgeText, PageActions, Section } from "@/components/studio/Elements";
import { CollectionBar, EditForm, EmptyRecords } from "@/components/studio/Collection";
import { Row, SwitchRow } from "./Rows";

export function MemoryEditor({ memory, close }: { memory: Memory; close: () => void }) {
  const [text, setText] = useState(memory.text.slice(0, 300));
  const current = useChat((s) => s.assistant);
  const agents = useAssistants((s) => s.items);
  const [assistant, pick] = useState(memory.assistant || (memory.id ? "mark" : current));
  const [category, change] = useState(memory.category);
  return (
    <ModalFrame title={memory.id ? "编辑记忆" : "添加记忆"} onClose={close}>
      <EditForm
        close={close}
        disabled={!text.trim()}
        save={() => {
          saveMemory({ ...memory, id: memory.id || uid(), text: text.trim(), category, assistant });
          close();
          toast.success("记忆已保存");
        }}
      >
        <label>
          分类
          <Picker
            label="记忆分类"
            value={category}
            items={memoryKinds.map((k) => [k, k])}
            onChange={change}
          />
        </label>
        <label>
          所属助理
          <Picker
            label="所属助理"
            value={assistant}
            onChange={pick}
            items={[["mark", "MarkAI"], ...agents.map((a) => [a.id, a.name] as [string, string])]}
          />
        </label>
        <label>
          内容
          <textarea
            aria-label="记忆内容"
            className="field"
            value={text}
            rows={4}
            maxLength={300}
            placeholder="例如，我希望会议纪要明确列出负责人和期限。"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="row spread caption">
          <span>保存到当前账号，可随时编辑或删除</span>
          <span>{text.length} / 300</span>
        </div>
      </EditForm>
    </ModalFrame>
  );
}

export function MemorySettings() {
  const all = useMemories((s) => s.items);
  const s = useSettings();
  const { remember, memoryEffort } = s;
  const [query, search] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [edit, open] = useState<Memory>();
  const current = useChat((c) => c.assistant);
  const agents = useAssistants((s) => s.items);
  const selected =
    agents.find((a) => a.id === current)?.memory === false
      ? []
      : selectMemory(all, memoryEffort, current, s.sharedMemory);
  const list = all.filter(
    (m) =>
      (kindFilter === "all" || m.category === kindFilter) &&
      (m.category + m.text).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <PageActions
        stats={[
          { label: "已保存条数", value: all.length },
          { label: "已启用条数", value: all.filter((m) => m.active).length },
          { label: "当前注入数", value: remember ? selected.length : 0 },
        ]}
        actions={
          <button
            className="btn sm"
            disabled={!all.length}
            onClick={() => {
              download(
                new Blob([JSON.stringify(all, null, 2)], {
                  type: "application/json;charset=utf-8",
                }),
                "MarkAI-偏好记忆.json",
              );
              toast.success("已导出记忆列表");
            }}
          >
            <Download size={14} />
            导出 JSON
          </button>
        }
      />

      <Section title="偏好记忆" icon={Brain}>
        <SwitchRow
          title="使用记忆"
          help="允许助理引用你保存的偏好。每个助理都可以单独关闭。"
          value={remember}
          change={(remember) => setPrefs({ remember })}
        />
        <SwitchRow
          title="记忆建议"
          help="提问以「请记住」或「以后请」开头时提示保存。确认后才会添加到记忆库。"
          value={s.autoExtractMemory}
          change={(autoExtractMemory) => setPrefs({ autoExtractMemory })}
        />
        <SwitchRow
          title="跨助理共享记忆"
          help="关闭后，不同助理仅能读取各自的专属偏好记录"
          value={s.sharedMemory}
          change={(sharedMemory) => setPrefs({ sharedMemory })}
        />
        <Row
          title="引用范围"
          help="精简只取最近一条，标准最多三条。可以从输入框的上下文用量中检查。"
        >
          <Segments
            label="引用范围"
            value={memoryEffort}
            items={[
              ["low", "精简"],
              ["medium", "标准"],
              ["high", "全部"],
            ]}
            onChange={(memoryEffort) => setPrefs({ memoryEffort })}
          />
        </Row>
        <Row title="记忆注入优先级" help="当记忆与当前话题指令出现冲突时的遵循权重">
          <Segments
            label="记忆注入优先级"
            value={s.memoryPriority}
            items={[
              ["high", "高优先"],
              ["balanced", "平衡"],
              ["reference", "仅作参考"],
            ]}
            onChange={(memoryPriority) => setPrefs({ memoryPriority })}
          />
        </Row>
      </Section>

      <Section
        title="已保存的记忆"
        icon={NotebookText}
        aside={<BadgeText>{all.length}</BadgeText>}
        description="通过问题下方的「记为偏好」添加。关闭使用记忆后仍可管理，删除后不再用于后续问答。"
      >
        <CollectionBar
          label="搜索记忆或分类"
          query={query}
          search={search}
          add={["添加记忆", () => open({ id: "", text: "", category: "表达偏好", active: true })]}
        >
          <div className="filter-line">
            {["all", ...memoryKinds].map((k) => (
              <button key={k} aria-pressed={kindFilter === k} onClick={() => setKindFilter(k)}>
                {k === "all" ? "全部" : k}
              </button>
            ))}
          </div>
        </CollectionBar>
        {list.map((m) => {
          const Icon =
            [BriefcaseBusiness, NotebookText, UserRound, GraduationCap][
              memoryKinds.findIndex((k) => k === m.category)
            ] ?? Brain;
          return (
            <div className="memory-item row" key={m.id}>
              <div className="flex-one">
                <span className="row caption">
                  <Icon size={14} />
                  {m.category} ·{" "}
                  {m.assistant && m.assistant !== "mark"
                    ? agents.find((a) => a.id === m.assistant)?.name || "已移除的助理"
                    : "MarkAI"}
                  {remember && selected.includes(m) && (
                    <BadgeText tone="success">当前可用</BadgeText>
                  )}
                </span>
                <p>{m.text}</p>
              </div>
              <div className="row">
                <IconButton
                  size={15}
                  label={"编辑记忆 " + m.category}
                  icon={PenLine}
                  onClick={() => open(m)}
                />
                <IconButton
                  size={15}
                  label={"删除记忆 " + m.category}
                  icon={Trash2}
                  onClick={() =>
                    ui.show({
                      type: "confirm",
                      title: "删除这条记忆？",
                      detail: m.text,
                      action: "删除记忆",
                      onConfirm: () => dropMemory(m.id),
                    })
                  }
                />
                <Toggle
                  label={"使用记忆 " + m.category}
                  value={m.active}
                  onChange={(active) => saveMemory({ ...m, active })}
                />
              </div>
            </div>
          );
        })}
        {!list.length && (
          <EmptyRecords
            label="还没有保存的记忆"
            clear={
              query || kindFilter !== "all"
                ? () => {
                    search("");
                    setKindFilter("all");
                  }
                : undefined
            }
          />
        )}
        {all.length > 0 && (
          <Row title="清空记忆" help="已有对话与个性化指令会保留">
            <button
              className="btn sm"
              onClick={() =>
                ui.show({
                  type: "confirm",
                  title: "清空全部记忆？",
                  detail: "这会删除当前账号中的 " + all.length + " 条偏好记忆。",
                  action: "清空记忆",
                  onConfirm: () => useMemories.setState({ items: [] }),
                })
              }
            >
              清空记忆
            </button>
          </Row>
        )}
      </Section>
      {edit && <MemoryEditor memory={edit} close={() => open(undefined)} />}
    </>
  );
}
