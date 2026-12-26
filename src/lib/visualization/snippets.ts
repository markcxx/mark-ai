import { completeFences } from "../fences";
import type { Block, Panel } from "../types";

export function previewHtml(text: string): Panel {
  const title = text.match(/<title\b[^>]*>([^<>]{1,120})<\/title>/i)?.[1].trim() || "网页预览";
  const file = {
    id: "preview-" + crypto.randomUUID(),
    kind: "html" as const,
    name: title.replace(/[/\\]/g, "-") + ".html",
    size: Math.ceil(new Blob([text]).size / 1024) + " KB",
    content: text,
    origin: "output" as const,
    createdAt: Date.now(),
  };
  return { type: "file", file };
}
export function firstPreview(blocks: Block[]): Panel | null {
  for (const block of blocks) {
    if (block.kind === "chart") return { type: "chart", chart: block.chart };
    if (block.kind !== "markdown") continue;
    for (const { language, text } of completeFences(block.text)) {
      if (!text.trim()) continue;
      if (language === "html") return previewHtml(text);
      if (["mermaid", "mindmap", "markmap", "echarts"].includes(language))
        return { type: "visual", language, text };
    }
  }
  return null;
}
