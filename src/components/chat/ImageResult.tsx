import { useState } from "react";
import { Copy, Download, Image as ImageIcon, ImagePlus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/Controls";
import { saveFile } from "@/lib/actions";
import type { WorkspaceFile } from "@/lib/types";
import { addAttachment, currentDraft, libraryIds, setOptions, useChat } from "@/stores/chat";
import { useAvailableModels } from "@/stores/registry";
import { ui } from "@/stores/ui";
import { FileRow } from "./Attachments";
import "@/styles/image-result.css";

async function asClipboardImage(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error();
  const image = await response.blob();
  if (image.type === "image/png") return image;
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error())), "image/png"),
    );
  } finally {
    bitmap.close();
  }
}
async function copyImage(url: string) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": asClipboardImage(url) })]);
    toast.success("图片已复制");
  } catch {
    toast.error("当前浏览器无法复制图片，请下载后使用");
  }
}

export function ImagePending({ label }: { label: string }) {
  return (
    <div className="image-pending" role="status">
      <ImageIcon size={34} strokeWidth={1.4} />
      {label}
    </div>
  );
}

export function ImageResult({ file, modelId }: { file: WorkspaceFile; modelId: string }) {
  const exists = useChat((s) => libraryIds(s).has(file.id));
  const models = useAvailableModels();
  const [status, change] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, retry] = useState(0);
  const [dimensions, measure] = useState("");
  if (!exists || !file.url) return <FileRow file={file} />;
  const original = models.find((m) => m.id === modelId && m.image);
  function edit() {
    const draft = currentDraft(useChat.getState());
    if (draft.files.some((f) => f.id !== file.id)) {
      toast("一次只能编辑一张图片，请先移除输入框里的其他附件");
      return;
    }
    const preferred = original || models.find((m) => m.image);
    if (!preferred) {
      toast("当前没有可用于编辑的图片模型");
      return;
    }
    addAttachment(file);
    setOptions({ modelId: preferred.id });
    ui.show(null);
    ui.focus();
    toast("已添加参考图，输入修改要求即可继续");
  }
  return (
    <figure className="image-result" data-file={file.id} data-status={status}>
      {status === "loading" && <ImagePending label="正在载入图片" />}
      {status === "failed" ? (
        <button
          className="image-retry row"
          onClick={() => {
            change("loading");
            retry((n) => n + 1);
          }}
        >
          <RefreshCw size={15} /> 图片未能载入，点此重试
        </button>
      ) : (
        <button
          className="image-result-open"
          disabled={status !== "ready"}
          aria-label="预览生成图片"
          onClick={() => ui.panel({ type: "file", file })}
        >
          <img
            src={file.url}
            key={attempt}
            alt="生成图片"
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              measure(w + " × " + h);
              change("ready");
            }}
            onError={() => change("failed")}
          />
        </button>
      )}
      {status === "ready" && (
        <figcaption className="row">
          <span className="caption flex-one truncate">
            {dimensions} · {file.size}
          </span>
          <button className="plain-btn row" onClick={edit}>
            <ImagePlus size={14} />
            继续编辑
          </button>
          {typeof ClipboardItem !== "undefined" && navigator.clipboard && (
            <IconButton
              icon={Copy}
              label="复制生成图片"
              size={16}
              onClick={() => void copyImage(file.url!)}
            />
          )}
          <IconButton
            icon={Download}
            label="下载生成图片"
            size={16}
            onClick={() => void saveFile(file)}
          />
        </figcaption>
      )}
    </figure>
  );
}
