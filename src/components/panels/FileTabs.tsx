import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Maximize, Minimize, PanelRightClose, Plus, Search, X } from "lucide-react";
import { libraryFiles, useChat } from "@/stores/chat";
import { closeFileTab, ui, useView } from "@/stores/ui";
import { IconButton, Popover, Hint } from "@/components/ui/Controls";
import { FileGlyph } from "@/components/ui/FileIcon";
import type { WorkspaceFile } from "@/lib/types";

function OpenTab() {
  const [show, setShow] = useState(false);
  const [filter, search] = useState("");
  const query = filter.trim().toLowerCase();
  const files = libraryFiles(useChat()).filter((file) => file.name.toLowerCase().includes(query));
  const [index, select] = useState(0);
  function open(file: WorkspaceFile) {
    ui.replacePanel({ type: "file", file });
    setShow(false);
    search("");
    select(0);
  }
  return (
    <Popover
      className="tab-picker"
      align="center"
      open={show}
      onOpenChange={(v) => {
        setShow(v);
        search("");
        select(0);
      }}
      trigger={<IconButton icon={Plus} label="新建文件标签页" size={17} />}
    >
      <label className="row tab-picker-search">
        <Search size={16} />
        <input
          autoFocus
          placeholder="查找并打开文件…"
          value={filter}
          aria-label="查找并打开文件"
          onChange={(e) => {
            search(e.target.value);
            select(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !files.length) return;
            if (e.key === "Enter") {
              e.preventDefault();
              open(files[index]);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const next = (index + files.length + (e.key === "ArrowUp" ? -1 : 1)) % files.length;
              select(next);
              document.getElementById("pick-file-" + next)?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </label>
      <div className="tab-pick-list">
        {files.map((f, i) => (
          <button
            key={f.id}
            id={"pick-file-" + i}
            className="menu-item"
            onPointerMove={() => select(i)}
            data-chosen={index === i}
            onClick={() => open(f)}
          >
            <FileGlyph kind={f.kind} size={19} />
            <span className="flex-one truncate">{f.name}</span>
            <span className="caption">{f.size}</span>
          </button>
        ))}
        {!files.length && <div className="empty">未找到匹配文件</div>}
      </div>
    </Popover>
  );
}
export function FileTabs({ active, overlay }: { active: WorkspaceFile; overlay: boolean }) {
  const { fileTabs: tabs, fullPanel, previous } = useView();
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [active.id, tabs.length]);
  function change(file: WorkspaceFile) {
    ui.replacePanel({ type: "file", file });
  }
  function move(i: number) {
    change(tabs[(i + tabs.length) % tabs.length]);
    requestAnimationFrame(() => current.current?.focus());
  }
  return (
    <header className="file-strip row">
      {!!previous.length && <IconButton label="返回上一级" icon={ChevronLeft} onClick={ui.back} />}
      <div className="file-tabs row" role="tablist" aria-label="已打开的文件">
        {tabs.map((file, i) => {
          const isCurrent = active.id === file.id;
          return (
            <div
              className="file-tab row"
              data-current={isCurrent}
              key={file.id}
              onAuxClick={(e) => {
                if (e.button === 1) closeFileTab(file.id);
              }}
            >
              <Hint label={file.name} side="bottom">
                <button
                  className="row flex-one"
                  ref={isCurrent ? current : null}
                  role="tab"
                  aria-selected={isCurrent}
                  aria-controls={"doc-view-" + file.id}
                  tabIndex={isCurrent ? 0 : -1}
                  onClick={() => change(file)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      move(i + (e.key === "ArrowRight" ? 1 : -1));
                    }
                    if (e.key === "Home") move(0);
                    if (e.key === "End") move(tabs.length - 1);
                    if (e.key === "Delete") closeFileTab(file.id);
                  }}
                >
                  <FileGlyph kind={file.kind} size={15} />
                  <span className="truncate">{file.name}</span>
                </button>
              </Hint>
              <IconButton
                icon={X}
                label={"关闭标签 " + file.name}
                size={13}
                onClick={() => closeFileTab(file.id)}
              />
            </div>
          );
        })}
      </div>
      <OpenTab />
      <div className="flex-one" />
      {!overlay && (
        <IconButton
          label={fullPanel ? "恢复分栏" : "全屏查看"}
          size={15}
          icon={fullPanel ? Minimize : Maximize}
          onClick={ui.expand}
        />
      )}
      <IconButton
        label="关闭详情"
        icon={overlay ? X : PanelRightClose}
        size={16}
        onClick={() => ui.panel(null)}
      />
    </header>
  );
}
