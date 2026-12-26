import { useRemote } from "@/hooks/useRemote";
import { LoadState } from "@/components/studio/LoadState";
import { flushAll } from "@/lib/sync";
import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Command,
  Download,
  FileJson,
  HardDrive,
  Keyboard,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { initialPrefs } from "@/data/catalog";
import { download, serialize } from "@/lib/actions";
import { activeReply, useChat } from "@/stores/chat";
import { generationDefaults, setGeneration } from "@/stores/generation";
import { setPrefs, useSettings } from "@/stores/settings";
import { useAvailableModels } from "@/stores/providers";
import { leaveStudio, openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { Picker } from "@/components/ui/Controls";
import { FilterInput } from "@/components/studio/SplitView";
import { Jump, PageActions, Section } from "@/components/studio/Elements";
import { Row, SwitchRow } from "./Rows";

export function Shortcuts() {
  const s = useSettings();
  const { enterMode, searchShortcut } = s;
  const [query, search] = useState("");
  const mod = /mac|ipad|iphone/i.test(navigator.platform) ? "⌘" : "Ctrl";
  const list = [
    {
      title: "工作台",
      keys: [
        ["新对话", mod, ...s.newChatShortcut.split("+")],
        ["搜索对话和命令", mod, ...(searchShortcut === "k" ? [] : ["Shift"]), "K"],
        ["切换侧边栏", mod, ...s.toggleSidebarShortcut.split("+")],
        [
          "聚焦消息输入框",
          ...(s.focusInputShortcut === "/" ? [] : [mod]),
          ...s.focusInputShortcut.split("+"),
        ],
        ["在当前对话中查找", mod, "F"],
        ["打开设置", mod, ","],
        ["快捷键列表", mod, "/"],
        ["退出当前面板或选择", "Esc"],
      ],
    },
    {
      title: "输入与引用",
      keys: [
        ["发送消息", ...(enterMode === "enter" ? ["Enter"] : [mod, "Enter"])],
        ["换行", ...(enterMode === "enter" ? ["Shift", "Enter"] : ["Enter"])],
        ["使用快捷指令", "/"],
        ["引用文件或邀请助理", "@"],
        ["引用选中文字", mod, "Shift", "L"],
        ["确认建议", "Tab"],
        ["选择上一条或下一条建议", "↑", "↓"],
      ],
    },
    {
      title: "文件与导航",
      keys: [
        ["保存正在编辑的文档", mod, "S"],
        ["在文件标签间切换", "←", "→"],
        ["搜索当前设置", "/"],
        ["在列表中移动", "↑", "↓"],
        ["确认当前选项", "Enter"],
      ],
    },
  ];
  const groups = list
    .map((group) => ({
      ...group,
      keys: group.keys.filter((row) =>
        row.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((group) => group.keys.length);
  return (
    <>
      <Section
        title="快捷键偏好"
        icon={Command}
        tone="cyan"
        aside={
          <button
            className="plain-btn"
            onClick={() => {
              setPrefs({
                enableShortcuts: true,
                enterMode: "enter",
                searchShortcut: "k",
                newChatShortcut: "Shift+O",
                toggleSidebarShortcut: "B",
                focusInputShortcut: "L",
              });
              toast.success("已恢复默认快捷键");
            }}
          >
            恢复默认
          </button>
        }
      >
        <SwitchRow
          title="启用全局快捷键"
          help="关闭后仅保留基础输入与 Esc 退出行为"
          value={s.enableShortcuts}
          change={(enableShortcuts) => setPrefs({ enableShortcuts })}
        />
        <Row title="全局搜索">
          <Picker
            label="全局搜索"
            items={[
              ["k", mod + " + K"],
              ["shift-k", mod + " + Shift + K"],
            ]}
            value={searchShortcut}
            onChange={(searchShortcut) => setPrefs({ searchShortcut })}
          />
        </Row>
        <Row title="发送消息">
          <Picker
            label="发送消息"
            items={[
              ["enter", "Enter"],
              ["modifier", mod + " + Enter"],
            ]}
            value={enterMode}
            onChange={(enterMode) => setPrefs({ enterMode })}
          />
        </Row>
        <Row title="新建对话">
          <Picker
            label="新建对话"
            items={[
              ["Shift+O", mod + " + Shift + O"],
              ["Shift+J", mod + " + Shift + J"],
              ["Shift+M", mod + " + Shift + M"],
            ]}
            value={s.newChatShortcut}
            onChange={(newChatShortcut) => setPrefs({ newChatShortcut })}
          />
        </Row>
        <Row title="切换侧边栏">
          <Picker
            label="切换侧边栏"
            items={[
              ["B", mod + " + B"],
              ["\\", mod + " + \\"],
              ["Shift+S", mod + " + Shift + S"],
            ]}
            value={s.toggleSidebarShortcut}
            onChange={(toggleSidebarShortcut) => setPrefs({ toggleSidebarShortcut })}
          />
        </Row>
        <Row
          title="聚焦输入框"
          help="部分浏览器优先处理地址栏快捷键。如有冲突，可选择单独的 / 键。"
        >
          <Picker
            label="聚焦输入框"
            items={[
              ["Shift+I", mod + " + Shift + I"],
              ["L", mod + " + L"],
              ["I", mod + " + I"],
              ["/", "/"],
            ]}
            value={s.focusInputShortcut}
            onChange={(focusInputShortcut) => setPrefs({ focusInputShortcut })}
          />
        </Row>
      </Section>

      <div className="hotkey-search">
        <FilterInput value={query} change={search} label="按操作或快捷键搜索" />
      </div>
      {groups.map(({ title, keys }) => (
        <Section key={title} title={title} icon={Keyboard} tone="blue" className="shortcuts">
          {keys.map(([label, ...keys]) => (
            <Row key={label} title={label}>
              <span className="row">
                {keys.map((k, idx) => (
                  <kbd key={k + idx}>{k}</kbd>
                ))}
              </span>
            </Row>
          ))}
        </Section>
      ))}
      {!groups.length && (
        <div className="empty">
          没有匹配的快捷键
          <button className="link" onClick={() => search("")}>
            清空搜索
          </button>
        </div>
      )}
    </>
  );
}

function human(bytes: number) {
  return bytes > 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : bytes > 1024
      ? (bytes / 1024).toFixed(1) + " KB"
      : bytes + " B";
}

export function Storage() {
  const s = useSettings();
  const state = useChat();
  const importRef = useRef<HTMLInputElement>(null);
  const { threads, labels, trash, drafts } = state;
  const result = useRemote<{
    limits: import("../../../shared/files").FileLimits;
    threads: number;
    other: number;
    files: { origin: string; bytes: number; count: number }[];
  }>("storage");
  const visible = useAvailableModels();
  if (!result.data || result.error) return <LoadState {...result} />;
  const storage = result.data;
  const count = (origin: string) =>
    storage.files.find((f) => f.origin === origin) || { count: 0, bytes: 0 };
  const uploads = count("upload"),
    generated = count("output");
  const data = threads.map((t) => ({
    title: t.title,
    updatedAt: t.updatedAt,
    labels: labels.filter((l) => l.threads.includes(t.id)).map((l) => l.name),
    messages: t.turns.map((turn) => ({
      prompt: turn.prompt,
      model: activeReply(turn).modelId,
      response: serialize([turn]),
    })),
  }));
  const payload = JSON.stringify(data, null, 2);
  const types = [
    { title: "对话记录", size: storage.threads, color: "var(--tone-blue)" },
    { title: "上传文件", size: uploads.bytes, color: "var(--tone-emerald)" },
    { title: "生成文件", size: generated.bytes, color: "var(--tone-orange)" },
    { title: "偏好与草稿", size: storage.other, color: "var(--tone-violet)" },
  ];
  const total = types.reduce((sum, d) => sum + d.size, 0);
  const save = (format: string) => {
    const text =
      format === "JSON"
        ? payload
        : threads.map((t) => "# " + t.title + "\n\n" + serialize(t.turns)).join("\n\n---\n\n");
    download(
      new Blob([text], {
        type: format === "JSON" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8",
      }),
      "MarkAI-对话记录." + (format === "JSON" ? "json" : "md"),
    );
  };
  const exportConfig = async () => {
    const { exportPreferences } = await import("@/lib/portable");
    let text = "";
    try {
      text = exportPreferences(useSettings.getState());
    } catch {
      toast.error("当前偏好包含无法导出的值，请检查字体和外观设置");
      return;
    }
    download(new Blob([text], { type: "application/json;charset=utf-8" }), "MarkAI-偏好配置.json");
    toast.success("已导出偏好配置");
  };
  return (
    <>
      <PageActions
        stats={[
          { label: "数据总量", value: human(total), tone: "blue" },
          { label: "活跃话题", value: threads.length, tone: "emerald" },
          { label: "文件数量", value: uploads.count + generated.count, tone: "amber" },
          { label: "回收站", value: trash.length, tone: "rose" },
        ]}
      />

      <Section
        title="存储与数据"
        icon={HardDrive}
        tone="blue"
        description="统计当前账号已保存的对话、文件与偏好，含回收站中的记录。"
      >
        <div className="storage-overview">
          <b>{human(total)}</b>
          <div className="storage-meter">
            {types.map((t) => (
              <span
                key={t.title}
                style={{ background: t.color, width: (100 * t.size) / Math.max(total, 1) + "%" }}
              />
            ))}
          </div>
          <div className="storage-labels row">
            {types.map((t) => (
              <span key={t.title} className="row">
                <i style={{ background: t.color }} />
                {t.title} <b>{human(t.size)}</b>
              </span>
            ))}
          </div>
        </div>
        <Row
          title="文件库"
          help={uploads.count + " 个上传文件 · " + generated.count + " 个生成文件"}
        >
          <button
            className="btn"
            onClick={() => {
              leaveStudio();
              ui.navigate("files");
            }}
          >
            打开文件库
            <ArrowUpRight />
          </button>
        </Row>
        <Row
          title={storage.limits.cloud ? "云端文件空间" : "文件存储"}
          help={
            "单个文件最多 " +
            human(storage.limits.maxFile) +
            (storage.limits.cloud ? " · 云端存储" : "")
          }
        >
          <span className="caption">
            {human(uploads.bytes + generated.bytes)}
            {storage.limits.maxTotal !== null ? " / " + human(storage.limits.maxTotal) : " 已使用"}
          </span>
        </Row>
        <Row title="已删除对话" help={trash.length + " 个话题可还原"}>
          <Jump onClick={() => openSettings("trash")}>回收站</Jump>
        </Row>
      </Section>

      <Section title="导出与配置同步" icon={FileJson} tone="emerald">
        <Row
          title="导出全部对话"
          help={"共 " + threads.length + " 个话题，包含当前版本的文字与引用，不包含附件原件。"}
          stack
        >
          {["JSON", "Markdown"].map((type) => (
            <button
              key={type}
              className="btn"
              disabled={!threads.length}
              onClick={() => save(type)}
            >
              <Download />
              导出 {type}
            </button>
          ))}
        </Row>
        <Row
          stack
          title="导入导出配置"
          help="将外观、对话、快捷键与语音偏好备份为 JSON，方便在多台设备间迁移"
        >
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 1024 * 1024) {
                toast.error("偏好文件不能超过 1 MB");
                e.target.value = "";
                return;
              }
              void Promise.all([file.text(), import("@/lib/portable")])
                .then(([text, { importPreferences }]) => {
                  const patch = importPreferences(text);
                  ui.show({
                    type: "confirm",
                    title: "导入偏好设置？",
                    detail:
                      "将应用 " +
                      Object.keys(patch).length +
                      " 项偏好。对话、用户资料和服务配置保持不变。",
                    action: "确认导入",
                    onConfirm: async () => {
                      setPrefs(patch);
                      try {
                        await flushAll();
                        toast.success("偏好配置已导入");
                      } catch {
                        /* sync error */
                      }
                    },
                  });
                })
                .catch(() => toast.error("配置格式无效，请选择 MarkAI 导出的偏好 JSON"));
              e.target.value = "";
            }}
          />
          <button className="btn" onClick={() => importRef.current?.click()}>
            <Upload size={15} />
            导入配置
          </button>
          <button className="btn" onClick={exportConfig}>
            <Download size={15} />
            导出配置
          </button>
        </Row>
      </Section>

      <Section title="恢复与重置" icon={Trash2} tone="rose">
        <Row title="清空草稿" help="清除所有尚未发送的文字和引用，保留文件库中的附件。">
          <button
            className="btn"
            disabled={
              !Object.values(drafts).some((d) => d.text || d.files.length || d.quotes?.length)
            }
            onClick={() =>
              ui.show({
                type: "confirm",
                title: "清空所有草稿？",
                detail: "未发送的内容将被清除，此操作无法撤销。",
                action: "清空草稿",
                onConfirm: async () => {
                  useChat.setState({ drafts: {} });
                  try {
                    await flushAll();
                    result.reload();
                    toast.success("草稿已清空");
                  } catch {
                    /* sync error */
                  }
                },
              })
            }
          >
            清空草稿
          </button>
        </Row>
        <Row title="重置偏好设置" help="恢复外观、生成参数和新对话默认值，保留资料与历史对话。">
          <button
            className="btn danger"
            onClick={() =>
              ui.show({
                type: "confirm",
                title: "重置偏好设置？",
                detail:
                  "个人资料、已添加的技能、对话和文件将保留。模型偏好与快捷键将恢复为初始值。",
                action: "重置偏好",
                onConfirm: () => {
                  setPrefs({
                    ...initialPrefs,
                    userName: s.userName,
                    userHandle: s.userHandle,
                    profile: s.profile,
                    organization: s.organization,
                    timezone: s.timezone,
                    website: s.website,
                    avatar: s.avatar,
                    interests: s.interests,
                    nickname: s.nickname,
                    role: s.role,
                    instructions: s.instructions,
                    defaultModel: visible.some((m) => m.id === initialPrefs.defaultModel)
                      ? initialPrefs.defaultModel
                      : (visible.find((m) => !m.image)?.id ?? ""),
                  });
                  setGeneration(generationDefaults);
                  toast.success("偏好已重置");
                },
              })
            }
          >
            重置
          </button>
        </Row>
      </Section>
    </>
  );
}
