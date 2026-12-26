import type { WorkspaceFile } from "@/lib/types";
import { FileIcon } from "@/components/ui/Identity";

function Miniature({ file }: { file: WorkspaceFile }) {
  if (file.kind === "image" && file.url) return <img loading="lazy" src={file.url} alt="" />;
  if (file.rows) {
    return (
      <span className="mini-sheet">
        {file.rows.slice(0, 7).map((row, i) => (
          <span key={i}>
            {row.slice(0, 5).map((cell, j) => (
              <span key={j} className="truncate">
                {cell}
              </span>
            ))}
          </span>
        ))}
      </span>
    );
  }
  if (file.content) {
    const lines = file.content.slice(0, 500).split("\n").filter(Boolean).slice(0, 9);
    return (
      <span className={"mini-doc " + file.kind}>
        {file.cover && <img alt="" src={file.cover} />}
        {lines.map((line, i) => (
          <span key={i} data-heading={line.startsWith("# ") ? 1 : line.startsWith("## ") ? 2 : 0}>
            {line.replace(/^#{1,2} /, "")}
          </span>
        ))}
      </span>
    );
  }
  return <FileIcon kind={file.kind} size={55} />;
}
export function FileThumbnail({ file }: { file: WorkspaceFile }) {
  return (
    <span aria-hidden className="grid-thumbnail">
      <Miniature file={file} />
    </span>
  );
}
