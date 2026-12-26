import { useGeneration } from "@/stores/generation";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Download,
  Ellipsis,
  Settings2,
  Bold,
  Heading2,
  Italic,
  List,
  Quote,
  Check,
  Copy,
  FileQuestion,
  Link2,
  PenLine,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CodeBlock } from "@/components/chat/RichText";
import { IconButton, Segments, Popover, Menu, MenuItem, Divider } from "@/components/ui/Controls";
import { copy, saveFile, dateLabel } from "@/lib/actions";
import { addAttachment, currentDraft, useChat } from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { api, warn } from "@/lib/api";
import type { WorkspaceFile } from "@/lib/types";

import { useOfficePreview } from "@/hooks/useOfficePreview";
import { ImportedWord } from "./ImportedWord";
import { DataSheet } from "./DataSheet";
import { DocumentOutline, Paper, PhotoPaper, Scale } from "./Paper";
import { useSettings } from "@/stores/settings";
import "@/styles/documents.css";

const Pdf = lazy(() => import("./Pdf"));
type FileView = "preview" | "source";
const extensions: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  py: "python",
};
function Sandbox({ html }: { html: string }) {
  const [ready, setReady] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // Let the browser paint the new frame before making its controls interactive.
  function loaded() {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => setReady(true));
    });
  }
  return (
    <>
      {!ready && (
        <div className="preview-skeleton" role="status" aria-label="准备网页预览">
          <i />
          <i />
          <i />
        </div>
      )}
      <iframe
        className="html-preview"
        style={{ visibility: ready ? "visible" : "hidden" }}
        title="网页预览"
        onLoad={loaded}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={
          `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'">` +
          html
        }
      />
    </>
  );
}

function Preview({ file, zoom }: { file: WorkspaceFile; zoom: number }) {
  const { kind, url, content = "", name } = file;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (kind === "xlsx" && file.rows)
    return <DataSheet rows={file.rows} title={file.sheetName} zoom={zoom} />;
  if (kind === "html") return <Sandbox html={content} />;
  if (kind === "docx" || kind === "markdown") return <Paper file={file} zoom={zoom} />;
  if (kind === "image" && url) return <PhotoPaper file={file} zoom={zoom} />;
  if (kind === "pdf" && url)
    return (
      <Suspense
        fallback={
          <div className="office-loading">
            <i />
            <i />
            <i />
          </div>
        }
      >
        <Pdf url={url} zoom={zoom} />
      </Suspense>
    );
  if (kind === "code")
    return <CodeBlock compact text={content} language={extensions[ext] ?? ext} />;
  if (kind === "text")
    return (
      <pre className="plain-paper" style={{ fontSize: zoom * 0.14 }}>
        {content || "（空文件）"}
      </pre>
    );
  return (
    <div className="empty">
      <FileQuestion size={32} />
      <p>暂时不能预览这个文件</p>
      <button className="btn" onClick={() => saveFile(file)}>
        下载到本地
      </button>
    </div>
  );
}
const formats = [
  ["标题", Heading2, "## ", ""],
  ["加粗", Bold, "**", "**"],
  ["斜体", Italic, "_", "_"],
  ["无序列表", List, "- ", ""],
  ["引用段落", Quote, "> ", ""],
] as const;

export function Documents({ file, active }: { file: WorkspaceFile; active: boolean }) {
  const needsText =
    ["code", "text", "markdown", "html"].includes(file.kind) &&
    !!file.url &&
    file.content === undefined;
  const [loaded, set] = useState<string>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!needsText || !file.url) return;
    const controller = new AbortController();
    fetch(file.url, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const text = await res.text();
        if (!controller.signal.aborted) set(text);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [needsText, file.url]);
  if (failed)
    return (
      <div hidden={!active} className="empty">
        无法读取文件，可能已从文件库移除。
      </div>
    );
  if (needsText && loaded === undefined)
    return (
      <div hidden={!active} className="page-skeleton">
        <i />
        <i />
        <i />
      </div>
    );
  return <DocumentContent active={active} file={needsText ? { ...file, content: loaded } : file} />;
}
function DocumentContent({ file, active }: { file: WorkspaceFile; active: boolean }) {
  const [mode, setMode] = useState<FileView>(() =>
    file.kind === "html" && useGeneration.getState().customTools.canvas === "源码"
      ? "source"
      : "preview",
  );
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(file.content ?? "");
  const [zoom, setZoom] = useState(() => useSettings.getState().defaultFileZoom);
  const attached = useChat((s) => currentDraft(s).files.some((f) => f.id === file.id));
  const view = useView((s) => s.view);
  const viewport = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const html = file.kind === "html",
    doc = file.kind === "docx",
    markdown = file.kind === "markdown";
  const editable = markdown || html || file.kind === "text" || file.kind === "code";
  const { loading, failure, preview } = useOfficePreview(file);
  const [sheet, pickSheet] = useState(0);
  const book = preview?.kind === "workbook" ? preview.sheets : undefined;
  const word = preview?.kind === "document" ? preview : undefined;
  const content = word?.content ?? file.content;
  const rows = book?.[sheet]?.rows ?? file.rows;
  const scalable = doc || markdown || ["text", "image", "xlsx", "pdf"].includes(file.kind);
  const hasText = !!content || !!rows?.length;
  const changed = value !== file.content;
  async function save() {
    if (!value.trim()) {
      toast.error("文档内容不能为空");
      return;
    }
    try {
      const saved = await api<WorkspaceFile>("artifacts", "POST", {
        kind: file.kind,
        name: file.name.replace(/(\.[^.]*)?$/, " · 修订$1"),
        content: value,
      });
      useChat.setState((s) => ({ uploads: [saved, ...s.uploads] }));
      setEditing(false);
      ui.panel({ type: "file", file: saved });
      toast.success("已保存副本");
    } catch (e) {
      warn(e);
    }
  }
  function format(left: string, right: string) {
    const el = editor.current;
    if (!el) return;
    const start = right ? el.selectionStart : value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const end = el.selectionEnd;
    setValue(value.slice(0, start) + left + value.slice(start, end) + right + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + left.length, end + left.length);
    });
  }
  function cancel() {
    setValue(file.content ?? "");
    setEditing(false);
  }
  async function attach() {
    let copy = file;
    if (!file.url && file.content !== undefined) {
      try {
        copy = await api<WorkspaceFile>("artifacts", "POST", {
          kind: file.kind,
          name: file.name,
          content: file.content,
        });
        useChat.setState((s) => ({ uploads: [copy, ...s.uploads] }));
      } catch (e) {
        warn(e);
        return;
      }
    }
    if (view !== "chats") ui.navigate("chats");
    else ui.panel(null);
    ui.select();
    addAttachment(copy);
    ui.focus();
  }
  const copyFile = () => copy(content ?? rows!.map((row) => row.join("\t")).join("\n"));
  return (
    <div
      id={"doc-view-" + file.id}
      role="tabpanel"
      aria-label={file.name}
      hidden={!active}
      data-kind={file.kind}
      className="document-preview"
    >
      <div className="document-controls row">
        {editing ? (
          <>
            <div className="row document-format flex-one">
              {markdown &&
                formats.map(([name, icon, left, right]) => (
                  <IconButton
                    key={name}
                    size={16}
                    icon={icon}
                    label={name}
                    onClick={() => format(left, right)}
                  />
                ))}
            </div>
            <IconButton icon={X} label="取消编辑" onClick={cancel} />
            <button className="btn primary sm" onClick={save}>
              <Check size={14} />
              保存副本
            </button>
          </>
        ) : (
          <>
            {html ? (
              <>
                <Segments
                  label="网页视图"
                  value={mode}
                  onChange={setMode}
                  items={[
                    ["preview", "预览"],
                    ["source", "源码"],
                  ]}
                />
                <div className="flex-one" />
              </>
            ) : (
              <DocumentOutline
                text={doc || markdown ? (content ?? "") : ""}
                name={file.name}
                viewport={viewport}
              />
            )}
            {editable && (
              <IconButton
                icon={PenLine}
                label="编辑文档"
                size={15}
                onClick={() => setEditing(true)}
              />
            )}
            <Menu trigger={<IconButton icon={Ellipsis} label="文件选项" size={16} />}>
              <div className="menu-label truncate">
                {file.size} · {dateLabel(file.createdAt)} ·{" "}
                {file.origin === "upload" ? "本地上传" : "对话生成"}
              </div>
              <Divider />
              <MenuItem icon={Download} onSelect={() => void saveFile(file)}>
                下载文件
              </MenuItem>
              {hasText && (
                <MenuItem icon={Copy} onSelect={() => void copyFile()}>
                  复制文件内容
                </MenuItem>
              )}
              <MenuItem icon={Copy} onSelect={() => void copy(file.name)}>
                复制文件名
              </MenuItem>
              <MenuItem icon={Link2} disabled={attached} onSelect={attach}>
                {attached ? "已引用" : "引用到对话"}
              </MenuItem>
            </Menu>
            {scalable && !failure && !loading && (
              <Popover
                className="view-options"
                align="end"
                trigger={<IconButton icon={Settings2} label="查看选项" size={16} />}
              >
                <div className="menu-label">缩放</div>
                <Scale value={zoom} setValue={setZoom} />
                <Divider />
                <button className="menu-item" onClick={() => setZoom(100)}>
                  适应窗口宽度
                </button>
                <button
                  className="menu-item"
                  onClick={() => setZoom(useSettings.getState().defaultFileZoom)}
                >
                  恢复默认缩放
                </button>
                {(doc || markdown) && (
                  <p className="caption">
                    {doc ? "Word 文档" : "Markdown"} · {content?.replace(/\s/g, "").length} 字符
                  </p>
                )}
              </Popover>
            )}
            <IconButton
              icon={Download}
              className="document-download"
              size={15}
              label="下载当前文件"
              onClick={() => void saveFile(file)}
            />
            <IconButton
              icon={Link2}
              className="document-attach"
              size={15}
              label={attached ? "已引用" : "引用"}
              disabled={attached}
              onClick={attach}
            />
          </>
        )}
      </div>
      <div ref={viewport} className={"document-viewport kind-" + file.kind}>
        {loading ? (
          <div className="office-loading" role="status" aria-label="正在读取本地文件">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        ) : failure ? (
          <div className="empty file-warning">
            <FileQuestion size={30} />
            <p>{failure}</p>
            <button className="btn" onClick={() => saveFile(file)}>
              下载原文件
            </button>
          </div>
        ) : word ? (
          <ImportedWord blocks={word.blocks} zoom={zoom} />
        ) : book ? (
          <DataSheet
            key={sheet}
            rows={rows ?? []}
            title={book[sheet]?.title ?? "工作表"}
            zoom={zoom}
            sheets={book.map((s) => s.title)}
            selectSheet={pickSheet}
          />
        ) : editing ? (
          <textarea
            ref={editor}
            aria-label="编辑文档内容"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "s") {
                e.preventDefault();
                save();
              }
              if (e.key === "Escape") {
                e.stopPropagation();
                cancel();
              }
            }}
          />
        ) : html ? (
          <>
            <div className="sandbox-frame" hidden={mode !== "preview"}>
              <Preview file={file} zoom={zoom} />
            </div>
            {mode === "source" && <CodeBlock compact text={file.content!} language="html" />}
          </>
        ) : (
          <Preview file={file} zoom={zoom} />
        )}
      </div>
      {editing && (
        <div className="row document-status spread">
          <span>
            {changed ? "尚未保存" : "编辑副本"} · {value.replace(/\s/g, "").length} 字符
          </span>
          <span>⌘ / Ctrl + S 保存</span>
        </div>
      )}
    </div>
  );
}
