import { useRuntime } from "@/stores/runtime";
import { fileSize } from "../../../shared/files";
import { useState } from "react";
import {
  ArrowDownWideNarrow,
  Check,
  Download,
  Ellipsis,
  ExternalLink,
  FileSearch,
  Folder,
  LayoutGrid,
  Link2,
  List,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Menu, MenuItem, IconButton, ModalFrame, Segments } from "@/components/ui/Controls";
import { FileIcon } from "@/components/ui/Identity";
import {
  currentDraft,
  libraryFiles,
  addAttachment,
  openThread,
  removeUpload,
  useChat,
} from "@/stores/chat";
import { FileThumbnail } from "./Thumbnail";
import { ui, useView } from "@/stores/ui";
import { dateLabel, saveFile, timeLabel } from "@/lib/actions";
import type { WorkspaceFile } from "@/lib/types";
import { Filters } from "./Filters";

function useFileFilter(query: string) {
  const [tab, setTab] = useState("全部");
  const files = useChat(libraryFiles);
  const items = files.filter(
    (file) =>
      (tab === "全部" || file.origin === (tab === "我上传的" ? "upload" : "output")) &&
      file.name.toLowerCase().includes(query.toLowerCase().trim()),
  );
  return { tab, setTab, items };
}

function Thumbnail({ file }: { file: WorkspaceFile }) {
  return file.kind === "image" && file.url ? (
    <img className="file-thumbnail" loading="lazy" src={file.url} alt="" />
  ) : (
    <FileIcon kind={file.kind} />
  );
}

function FileEntry({ file, grid }: { file: WorkspaceFile; grid: boolean }) {
  const active = useView((s) => s.panel?.type === "file" && s.panel.file.id === file.id);
  const threads = useChat((s) => s.threads);
  const attached = useChat((s) => currentDraft(s).files.some((f) => f.id === file.id));
  const origin = threads.find((t) =>
    t.turns.some((turn) =>
      turn.replies[turn.current].blocks.some((b) => b.kind === "file" && b.file.id === file.id),
    ),
  );
  const preview = () => ui.panel({ type: "file", file });
  function remove() {
    ui.show({
      type: "confirm",
      title: "永久删除文件？",
      detail:
        "将删除「" +
        file.name +
        "」。" +
        (file.cloud ? "云端的文件也将永久删除。" : "") +
        "对话和分享中的附件将无法打开，此操作无法撤销。",
      action: "永久删除",
      onConfirm: async () => {
        if (await removeUpload(file.id)) toast.success("已删除文件");
      },
    });
  }
  function attach() {
    ui.navigate("chats");
    addAttachment(file);
    ui.focus();
  }
  return (
    <article className="library-file" aria-current={active || undefined}>
      <button className="library-entry" onClick={preview} aria-label={"预览 " + file.name}>
        {grid && <FileThumbnail file={file} />}
        <span className="entry-caption row">
          <Thumbnail file={file} />
          <span className="flex-one">
            <span className="truncate file-title">{file.name}</span>
            <span className="caption">
              {file.origin === "upload" ? "我上传的" : "对话生成"} · {file.size}
              {grid && <span className="grid-date"> · {dateLabel(file.createdAt)}</span>}
            </span>
          </span>
        </span>
      </button>
      <span className="caption library-time">
        {dateLabel(file.createdAt)} {timeLabel(file.createdAt)}
      </span>
      <div className="row file-commands">
        <IconButton
          icon={Link2}
          disabled={attached}
          label={attached ? "已添加至对话" : "引用 " + file.name}
          size={16}
          onClick={attach}
        />
        <IconButton
          icon={Download}
          label={"下载 " + file.name}
          size={16}
          onClick={() => saveFile(file)}
        />
        <Menu trigger={<IconButton icon={Ellipsis} label={file.name + "的操作"} />}>
          <MenuItem icon={FileSearch} onSelect={preview}>
            预览文件
          </MenuItem>
          {origin && (
            <MenuItem icon={ExternalLink} onSelect={() => openThread(origin.id)}>
              去原对话
            </MenuItem>
          )}
          <MenuItem icon={Trash2} danger onSelect={remove}>
            删除文件
          </MenuItem>
        </Menu>
      </div>
    </article>
  );
}

const fileTabs = ["全部", "对话生成", "我上传的"];
export function Files({ query }: { query: string }) {
  const limits = useRuntime((s) => s.fileLimits);
  const { items, tab, setTab } = useFileFilter(query);
  const [layout, setLayout] = useState<"list" | "grid">("grid");
  const [sorting, sortBy] = useState("最近更新");
  const sorted = items.toSorted((a, b) =>
    sorting === "文件名称"
      ? a.name.localeCompare(b.name, "zh-CN")
      : sorting === "文件类型"
        ? a.kind.localeCompare(b.kind)
        : b.createdAt - a.createdAt,
  );
  return (
    <>
      <Filters value={tab} items={fileTabs} change={setTab}>
        <Segments
          label="文件布局"
          value={layout}
          onChange={setLayout}
          items={[
            [
              "list",
              <>
                <List size={16} />
                <span className="sr-only">列表视图</span>
              </>,
            ],
            [
              "grid",
              <>
                <LayoutGrid size={15} />
                <span className="sr-only">网格视图</span>
              </>,
            ],
          ]}
        />
      </Filters>
      <div className="row library-file-summary">
        <span>
          {tab === "全部" ? "全部文件" : tab} <b>{items.length}</b>
        </span>
        <span className="muted">
          支持拖拽添加{limits && " · 单个文件 " + fileSize(limits.maxFile) + " 以内"}
        </span>
        <Menu
          trigger={
            <button className="plain-btn">
              <ArrowDownWideNarrow size={15} />
              {sorting}
            </button>
          }
        >
          {["最近更新", "文件名称", "文件类型"].map((name) => (
            <MenuItem key={name} checked={name === sorting} onSelect={() => sortBy(name)}>
              {name}
            </MenuItem>
          ))}
        </Menu>
      </div>
      <div className={"library-files " + layout}>
        {sorted.map((f) => (
          <FileEntry key={f.id} file={f} grid={layout === "grid"} />
        ))}
      </div>
      {!items.length && (
        <div className="empty">
          <Folder size={30} />
          <p>没有找到文件</p>
        </div>
      )}
    </>
  );
}

export function FilePicker() {
  const [query, setQuery] = useState("");
  const { items, tab, setTab } = useFileFilter(query);
  const [selection, setSelection] = useState<WorkspaceFile[]>([]);
  const draft = useChat(currentDraft);
  const limit = Math.max(0, 4 - draft.files.length);
  function toggle(file: WorkspaceFile) {
    if (selection.some((f) => f.id === file.id))
      setSelection(selection.filter((f) => f.id !== file.id));
    else if (selection.length >= limit) toast.error("每条消息最多添加 4 个文件");
    else setSelection([...selection, file]);
  }
  return (
    <ModalFrame title="从文件库选择" className="file-picker" onClose={() => ui.show(null)}>
      <div className="file-picker-filter">
        <label className="field row">
          <Search size={15} />
          <input
            placeholder="搜索文件"
            value={query}
            className="flex-one"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Filters value={tab} items={fileTabs} change={setTab} />
      </div>
      <div className="modal-body">
        {items.map((file) => {
          const attached = draft.files.some((f) => f.id === file.id);
          const checked = attached || selection.some((f) => f.id === file.id);
          return (
            <button
              key={file.id}
              className="pick-file"
              aria-pressed={checked}
              disabled={attached}
              onClick={() => toggle(file)}
            >
              <Thumbnail file={file} />
              <span className="flex-one">
                <span className="truncate file-title">{file.name}</span>
                <span className="caption">{file.size}</span>
              </span>
              <span className="check-box">{checked && <Check size={14} />}</span>
            </button>
          );
        })}
        {!items.length && <span className="empty">没有匹配的文件</span>}
      </div>
      <div className="modal-footer">
        <span className="caption flex-one">可再选 {limit - selection.length} 个</span>
        <button className="btn" onClick={() => ui.show(null)}>
          取消
        </button>
        <button
          className="btn primary"
          disabled={!selection.length}
          onClick={() => {
            selection.forEach(addAttachment);
            ui.show(null);
            ui.focus();
          }}
        >
          添加{selection.length ? " " + selection.length + " 个文件" : ""}
        </button>
      </div>
    </ModalFrame>
  );
}
