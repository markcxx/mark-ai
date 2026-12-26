import { useState } from "react";
import { Check, Clock, Hash, MessageSquare, PenLine, RotateCcw, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { labelColors, type ThreadLabel } from "@/data/organization";
import { uid } from "@/lib/id";
import { dateLabel } from "@/lib/actions";
import {
  saveLabel,
  removeLabel,
  restoreThread,
  purgeThreads,
  expiredTopics,
  useChat,
} from "@/stores/chat";
import { setPrefs, useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { IconButton, ModalFrame, Picker } from "@/components/ui/Controls";
import { BadgeText, OptionDot, Section } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { FilterInput } from "@/components/studio/SplitView";
import { CollectionBar, EditForm, EmptyRecords } from "@/components/studio/Collection";
import { Row, SwitchRow } from "./Rows";

function LabelDialog({ label, close }: { label: ThreadLabel; close: () => void }) {
  const { labels, threads } = useChat();
  const [query, search] = useState("");
  const [value, set] = useState(label);
  const conflict = labels.some(
    (l) => l.id !== value.id && l.name.toLowerCase() === value.name.trim().toLowerCase(),
  );
  const list = threads.filter((t) => t.title.toLowerCase().includes(query.trim().toLowerCase()));
  const toggle = (id: string) =>
    set({
      ...value,
      threads: value.threads.includes(id)
        ? value.threads.filter((t) => t !== id)
        : [...value.threads, id],
    });
  return (
    <ModalFrame title={label.id ? "编辑标签" : "新建标签"} onClose={close}>
      <EditForm
        close={close}
        disabled={!value.name.trim() || conflict}
        save={() => {
          saveLabel({ ...value, name: value.name.trim(), id: value.id || uid() });
          close();
          toast.success("标签已保存");
        }}
      >
        <label>
          标签名称
          <input
            className="field"
            maxLength={20}
            placeholder="例如，灵感收集"
            value={value.name}
            onChange={(e) => set({ ...value, name: e.target.value.replace(/^#+/, "") })}
          />
        </label>
        {conflict && <p className="caption danger">同名标签已存在，请换一个名称</p>}
        <div className="color-options row">
          {labelColors.map((color, i) => (
            <OptionDot
              key={color}
              name={["红色", "橙色", "金色", "绿色", "青色", "蓝色", "紫色", "粉色", "灰色"][i]}
              color={color}
              current={color === value.color}
              onClick={() => set({ ...value, color })}
            />
          ))}
        </div>
        <div className="label-select-title row spread">
          <b>关联话题</b>
          <span className="caption">
            已选 {threads.filter((t) => value.threads.includes(t.id)).length} 项
          </span>
        </div>
        <FilterInput label="搜索话题" value={query} change={search} />
        <div className="label-topics">
          {list.map((t) => (
            <button
              type="button"
              key={t.id}
              aria-pressed={value.threads.includes(t.id)}
              className="row"
              onClick={() => toggle(t.id)}
            >
              <MessageSquare size={14} />
              <span className="flex-one truncate">{t.title}</span>
              <span className="topic-check">
                <Check size={12} />
              </span>
            </button>
          ))}
          {!list.length && <p className="caption">没有找到匹配的话题</p>}
        </div>
      </EditForm>
    </ModalFrame>
  );
}

export function Labels() {
  const s = useSettings();
  const labels = useChat((c) => c.labels);
  const threads = useChat((c) => c.threads);
  const [editing, edit] = useState<ThreadLabel>();
  const [query, search] = useState("");
  const list = labels.filter((l) =>
    l.name.toLowerCase().includes(query.replace(/^#/, "").trim().toLowerCase()),
  );
  return (
    <>
      <Section title="分类偏好" icon={Tags}>
        <SwitchRow
          title="自动匹配标签"
          help="首轮问题中提到已有标签名称时自动归类，可以撤销。"
          value={s.autoTagThreads}
          change={(autoTagThreads) => setPrefs({ autoTagThreads })}
        />
        <SwitchRow
          title="侧边栏显示标签分组"
          help="在工作台左侧最近对话区域旁展示彩色标签筛选"
          value={s.showLabelsInSidebar}
          change={(showLabelsInSidebar) => setPrefs({ showLabelsInSidebar })}
        />
      </Section>
      <Section
        title="话题标签"
        icon={Hash}
        description="给一个话题加上多个标签。打开全局搜索，输入 # 和标签名称即可找到相关话题。"
        aside={<BadgeText>{labels.length}</BadgeText>}
      >
        <CollectionBar
          label="搜索标签"
          query={query}
          search={search}
          add={[
            "新建标签",
            () =>
              edit({
                id: "",
                name: "",
                color: labelColors[labels.length % labelColors.length],
                threads: [],
              }),
          ]}
        />
        {list.map((l) => {
          const related = threads.filter((t) => l.threads.includes(t.id));
          return (
            <RecordRow
              key={l.id}
              title={l.name}
              description={related.length + " 个话题"}
              emblem={
                <span className="label-mark" style={{ color: l.color }}>
                  <Hash size={17} />
                </span>
              }
            >
              <button className="btn sm" onClick={() => edit(l)}>
                <PenLine size={14} />
                编辑
              </button>
              <IconButton
                icon={Trash2}
                label={"删除标签 " + l.name}
                onClick={() =>
                  ui.show({
                    type: "confirm",
                    title: "删除「" + l.name + "」？",
                    detail: "只移除标签，关联的 " + related.length + " 个话题将保留。",
                    action: "删除标签",
                    onConfirm: () => {
                      removeLabel(l.id);
                      toast.success("已删除标签");
                    },
                  })
                }
              />
            </RecordRow>
          );
        })}
        {!list.length && (
          <EmptyRecords label="还没有标签" clear={query ? () => search("") : undefined} />
        )}
        {editing && <LabelDialog label={editing} close={() => edit(undefined)} />}
      </Section>
    </>
  );
}

export function Trash() {
  const s = useSettings();
  const trash = useChat((c) => c.trash);
  const [query, search] = useState("");
  const list = trash.filter((t) =>
    t.thread.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const purge = (ids: string[], title: string) =>
    ui.show({
      type: "confirm",
      title,
      detail: "将永久移除 " + ids.length + " 个话题及其消息，无法撤销。",
      action: "彻底删除",
      onConfirm: () => {
        purgeThreads(ids);
        toast.success("已彻底删除");
      },
    });
  return (
    <>
      <Section title="保留策略" icon={Clock}>
        <Row title="自动清理周期" help="打开工作台时清理过期话题并撤销分享。文件库里的原件会保留。">
          <Picker
            label="自动清理周期"
            value={s.trashRetention}
            items={[
              ["7", "保留 7 天"],
              ["15", "保留 15 天"],
              ["30", "保留 30 天"],
              ["never", "永不自动清理"],
            ]}
            onChange={(trashRetention) => {
              if (trashRetention === "never") {
                setPrefs({ trashRetention, trashCleanupConfirmed: false });
                return;
              }
              const ids = expiredTopics(trashRetention);
              ui.show({
                type: "confirm",
                title: "启用自动清理？",
                detail:
                  "移入回收站超过 " +
                  trashRetention +
                  " 天的话题和对应分享将被永久删除。" +
                  (ids.length ? "当前将清理 " + ids.length + " 个话题。" : "当前没有过期话题。"),
                action: "确认启用",
                onConfirm: () => {
                  setPrefs({ trashRetention, trashCleanupConfirmed: true });
                  purgeThreads(ids);
                },
              });
            }}
          />
        </Row>
      </Section>
      <Section
        title="最近删除的话题"
        icon={Trash2}
        description="还原会保留话题中的附件、消息版本与标签。永久删除话题也会撤销它的分享链接。"
        aside={<BadgeText>{trash.length}</BadgeText>}
      >
        <CollectionBar label="搜索已删除的话题" query={query} search={search}>
          <button
            className="btn"
            disabled={!trash.length}
            onClick={() =>
              purge(
                trash.map((t) => t.thread.id),
                "清空回收站？",
              )
            }
          >
            <Trash2 />
            清空回收站
          </button>
        </CollectionBar>
        {list.map(({ thread: t, removed }) => (
          <RecordRow
            key={t.id}
            icon={MessageSquare}
            title={t.title}
            description={dateLabel(removed) + " 删除 · " + t.turns.length + " 组问答"}
          >
            <button className="btn sm" onClick={() => restoreThread(t.id)}>
              <RotateCcw />
              还原
            </button>
            <IconButton
              icon={Trash2}
              label={"彻底删除 " + t.title}
              onClick={() => purge([t.id], "彻底删除「" + t.title + "」？")}
            />
          </RecordRow>
        ))}
        {!list.length && (
          <EmptyRecords label="回收站是空的" clear={query ? () => search("") : undefined} />
        )}
      </Section>
    </>
  );
}
