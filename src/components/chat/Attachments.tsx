import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Copy, Download, Link2, X } from "lucide-react";
import { ui, useView } from "@/stores/ui";
import { FileGlyph } from "@/components/ui/FileIcon";
import { addAttachment, useChat, libraryIds } from "@/stores/chat";
import { saveFile, copy } from "@/lib/actions";
import type { Photo, WorkspaceFile } from "@/lib/types";
import { photoUrl } from "@/data/research";
import { FileIcon } from "@/components/ui/Identity";
import { IconButton, Menu, MenuItem, Hint } from "@/components/ui/Controls";
import "photoswipe/style.css";

async function openGallery(items: Photo[], index: number, trigger: HTMLButtonElement) {
  const parent = trigger.closest<HTMLElement>('[role="dialog"]');
  const thumbnails = trigger.parentElement?.querySelectorAll("img");
  try {
    const { default: PhotoSwipe } = await import("photoswipe");
    const gallery = new PhotoSwipe({
      appendToEl: parent ?? document.body,
      errorMsg: "图片已失效或加载失败",
      dataSource: items.map((item, i) => ({
        src: photoUrl(item),
        width: thumbnails?.[i]?.naturalWidth || item.width,
        height: thumbnails?.[i]?.naturalHeight || item.height,
        alt: item.alt,
      })),
      index,
      showAnimationDuration: document.documentElement.dataset.reduceMotion === "true" ? 0 : 160,
      hideAnimationDuration: document.documentElement.dataset.reduceMotion === "true" ? 0 : 165,
      bgOpacity: 0.93,
      showHideAnimationType: "fade",
      closeTitle: "关闭",
      zoomTitle: "缩放",
      arrowPrevTitle: "上一张",
      arrowNextTitle: "下一张",
    });
    gallery.on("bindEvents", () => gallery.element?.setAttribute("data-interactive", "true"));
    gallery.on("contentLoadImage", ({ content }) => {
      if (content.element instanceof HTMLImageElement)
        content.element.referrerPolicy = "no-referrer";
    });
    // Image search may omit dimensions. Fit a lazy-loaded slide to its actual aspect ratio.
    gallery.on("loadComplete", ({ content, slide, isError }) => {
      const image = content.element;
      if (
        isError ||
        !(image instanceof HTMLImageElement) ||
        !image.naturalWidth ||
        !image.naturalHeight
      )
        return;
      if (slide.width === image.naturalWidth && slide.height === image.naturalHeight) return;
      slide.width = content.width = slide.data.width = image.naturalWidth;
      slide.height = content.height = slide.data.height = image.naturalHeight;
      slide.resize();
    });
    if (trigger.isConnected && !document.querySelector(".pswp")) gallery.init();
  } catch {
    toast.error("图片未能打开，请重试");
  }
}
export function Gallery({ items }: { items: Photo[] }) {
  const [failed, fail] = useState<string[]>([]);
  const available = items.filter((photo) => photo.url && !failed.includes(photoUrl(photo)));
  if (!available.length) return null;
  return (
    <div className="gallery">
      {available.map((photo, index) => (
        <button
          key={photo.url || photo.name}
          aria-label={"放大查看" + photo.alt}
          onClick={(event) => openGallery(available, index, event.currentTarget)}
        >
          <img
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => fail((current) => [...current, photoUrl(photo)])}
            src={photoUrl(photo)}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            draggable={false}
          />
        </button>
      ))}
    </div>
  );
}
export function FileRow({
  file,
  compact = false,
  onRemove,
}: {
  file: WorkspaceFile;
  compact?: boolean;
  onRemove?: () => void;
}) {
  const active = useView((s) => s.panel?.type === "file" && s.panel.file.id === file.id);
  const available = useChat((s) => libraryIds(s).has(file.id));
  if (!available)
    return (
      <div className={"file-row removed" + (compact ? " compact" : "")}>
        <FileIcon kind={file.kind} />
        <span className="flex-one">
          <span className="file-title truncate">{file.name}</span>
          <span className="file-meta">文件已移除</span>
        </span>
        {onRemove && (
          <IconButton label={"移除 " + file.name} icon={X} size={15} onClick={onRemove} />
        )}
      </div>
    );
  const preview = () => ui.panel({ type: "file", file });
  return (
    <div
      data-file={file.id}
      aria-current={active || undefined}
      className={"file-row" + (compact ? " compact" : "")}
    >
      <button className="file-main" onClick={preview} aria-label={"打开 " + file.name}>
        {file.kind === "image" && file.url ? (
          <img src={file.url} alt="" />
        ) : compact ? (
          <FileIcon kind={file.kind} />
        ) : (
          <FileGlyph kind={file.kind} size={22} />
        )}
        <span className="flex-one">
          <span className="file-title truncate">{file.name}</span>
          {compact && (
            <span className="file-meta">
              {file.name.split(".").pop()?.toUpperCase()} · {file.size}
            </span>
          )}
        </span>
      </button>
      {onRemove ? (
        <IconButton label={"移除 " + file.name} icon={X} size={15} onClick={onRemove} />
      ) : (
        !compact && (
          <div className="file-actions">
            <Hint label={"预览 " + file.name + " · " + file.size}>
              <button className="file-open" aria-label="预览文件" onClick={preview}>
                打开
              </button>
            </Hint>
            <Menu
              trigger={<IconButton icon={ChevronDown} label={file.name + "的更多操作"} size={14} />}
            >
              <div className="menu-label">
                {file.name.split(".").pop()?.toUpperCase()} · {file.size}
              </div>
              <MenuItem icon={Download} onSelect={() => void saveFile(file)}>
                下载文件
              </MenuItem>
              <MenuItem
                icon={Link2}
                onSelect={() => {
                  addAttachment(file);
                  ui.focus();
                }}
              >
                引用到输入框
              </MenuItem>
              <MenuItem icon={Copy} onSelect={() => void copy(file.name)}>
                复制文件名
              </MenuItem>
            </Menu>
          </div>
        )
      )}
    </div>
  );
}
