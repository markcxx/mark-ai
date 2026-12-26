import "@/styles/library.css";
import { useRef, useState } from "react";
import { ArrowLeft, ChartNoAxesColumn, Search, Upload, X } from "lucide-react";
import { IconButton } from "@/components/ui/Controls";
import { MobileMenu } from "@/components/shell/Header";
import { importFiles } from "@/lib/uploads";
import { ui } from "@/stores/ui";
import { Files } from "./Files";
import { Tools } from "./Tools";
import { Models, ModelCount } from "./Models";

type Kind = "tools" | "files" | "models";
const titles = { tools: "技能中心", files: "文件库", models: "模型库" };
const placeholders = { tools: "搜索技能名称或用途", files: "搜索文件", models: "搜索模型或厂商" };

export function Library({ kind }: { kind: Kind }) {
  const [query, setQuery] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const search = (
    <label className="field row library-search">
      <Search size={17} />
      <input
        aria-label={placeholders[kind]}
        placeholder={placeholders[kind]}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="flex-one"
      />
      {query && <IconButton icon={X} label="清空筛选" onClick={() => setQuery("")} size={14} />}
    </label>
  );
  return (
    <div
      className="library"
      onDragOver={(e) => {
        if (kind === "files" && e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (kind === "files") void importFiles(e.dataTransfer.files, false);
      }}
    >
      <header className="topbar">
        <MobileMenu />
        <IconButton icon={ArrowLeft} label="返回当前对话" onClick={() => ui.navigate("chats")} />
        <h1 className="library-title">{titles[kind]}</h1>
        {kind === "models" && <ModelCount />}
        <div className="top-actions">
          {kind === "files" && (
            <>
              <input
                type="file"
                hidden
                multiple
                ref={upload}
                aria-label="上传本地文件"
                onChange={(e) => {
                  if (e.target.files) void importFiles(e.target.files, false);
                  e.target.value = "";
                }}
              />
              <button className="btn sm primary" onClick={() => upload.current?.click()}>
                <Upload />
                添加文件
              </button>
            </>
          )}
          {kind === "models" && (
            <button className="btn sm" onClick={() => ui.navigate("rankings")}>
              <ChartNoAxesColumn size={15} />
              模型排名
            </button>
          )}
          {kind === "tools" && (
            <button className="btn sm" onClick={() => ui.navigate("chats")}>
              返回对话
            </button>
          )}
        </div>
      </header>
      <div className="library-scroll">
        <div className="library-body" data-library={kind}>
          {kind !== "models" && search}
          {kind === "tools" ? (
            <Tools query={query} />
          ) : kind === "models" ? (
            <Models query={query}>{search}</Models>
          ) : (
            <Files query={query} />
          )}
        </div>
      </div>
      {drag && (
        <div className="drop-zone">
          <Upload size={24} />
          松开以添加文件到文件库
        </div>
      )}
    </div>
  );
}
