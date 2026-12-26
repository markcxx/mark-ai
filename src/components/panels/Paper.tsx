import { useState, type RefObject } from "react";
import { Check, ChevronDown, Ellipsis, Maximize, Minus, Plus } from "lucide-react";
import { IconButton, Menu, MenuItem, Popover } from "@/components/ui/Controls";
import { RichText } from "@/components/chat/RichText";
import { dateLabel } from "@/lib/actions";
import type { WorkspaceFile } from "@/lib/types";

export function Scale({ value, setValue }: { value: number; setValue: (n: number) => void }) {
  return (
    <div className="document-scale row">
      <IconButton
        icon={Minus}
        size={15}
        label="缩小"
        disabled={value <= 50}
        onClick={() => setValue(Math.max(50, value - 10))}
      />
      <Menu
        align="start"
        className="zoom-menu"
        trigger={
          <button className="row plain-btn latin" aria-label={"缩放比例 " + value + "%"}>
            {value}%<ChevronDown size={12} />
          </button>
        }
      >
        <MenuItem icon={Maximize} onSelect={() => setValue(100)}>
          适应窗口
        </MenuItem>
        {[50, 75, 100, 125, 150, 175, 200].map((n) => (
          <MenuItem key={n} checked={value === n} onSelect={() => setValue(n)}>
            {n}%
          </MenuItem>
        ))}
      </Menu>
      <IconButton
        icon={Plus}
        size={15}
        label="放大"
        disabled={value >= 200}
        onClick={() => setValue(Math.min(200, value + 10))}
      />
    </div>
  );
}
export function DocumentOutline({
  text,
  viewport,
  name,
}: {
  name: string;
  text: string;
  viewport: RefObject<HTMLDivElement | null>;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const headings = Array.from(text.matchAll(/^(#{1,3})\s+(.+)$/gm));
  if (headings.length === 0)
    return (
      <span className="file-crumb row">
        <span className="truncate">{name}</span>
      </span>
    );
  return (
    <Popover
      className="doc-index"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button className="file-crumb row" aria-label="文档目录">
          <Ellipsis size={13} />
          <i>/</i>
          <span className="truncate">{name}</span>
        </button>
      }
    >
      <div className="menu-label">文档目录</div>
      {headings.map((match, i) => (
        <button
          key={i}
          className="menu-item"
          style={{ paddingLeft: 12 + (match[1].length - 1) * 17 }}
          aria-current={selected === i || undefined}
          onClick={() => {
            const heading = viewport.current?.querySelectorAll(".doc-paper :is(h1,h2,h3)")[i];
            heading?.scrollIntoView({
              block: "start",
              behavior:
                document.documentElement.dataset.reduceMotion === "true" ? "instant" : "smooth",
            });
            setOpen(false);
            setSelected(i);
          }}
        >
          <span className="truncate flex-one">{match[2]}</span>
          {selected === i && <Check size={13} />}
        </button>
      ))}
    </Popover>
  );
}

export function Paper({ file, zoom }: { file: WorkspaceFile; zoom: number }) {
  const text = file.content ?? "";
  return (
    <div className="paper-canvas">
      <article className="doc-paper" style={{ fontSize: zoom / 100 + "em", maxWidth: 8 * zoom }}>
        <RichText text={text || "（空文档）"} documentMode />
        <footer className="row spread">
          <span className="truncate">{file.name.replace(/\.[^.]+$/, "")}</span>
          <span>{dateLabel(file.createdAt)}</span>
        </footer>
      </article>
    </div>
  );
}

export function PhotoPaper({ file, zoom }: { file: WorkspaceFile; zoom: number }) {
  const [resolution, setResolution] = useState("");
  return (
    <>
      <div className="picture-canvas">
        <div
          style={{
            width: zoom + "%",
            height: zoom + "%",
            margin: zoom <= 100 ? "auto" : undefined,
          }}
        >
          <img
            draggable={false}
            src={file.url}
            alt={file.name}
            onLoad={(e) =>
              setResolution(e.currentTarget.naturalWidth + " × " + e.currentTarget.naturalHeight)
            }
          />
        </div>
      </div>
      {resolution && (
        <div className="document-status row spread">
          <span>{resolution} px</span>
          {file.size}
        </div>
      )}
    </>
  );
}
