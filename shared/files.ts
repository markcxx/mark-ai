import type { FileKind } from "../src/lib/types";
export type FileLimits = {
  maxTotal: number | null;
  maxFile: number;
  maxAvatar: number;
  sharedAvatar?: boolean;
  cloud: boolean;
};
export function detectKind(name: string, mime: string): FileKind {
  const ext = name.toLowerCase().split(".").pop() || "";
  if (/^image\/(png|webp|avif|jpeg|gif|bmp)$/i.test(mime)) return "image";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (["xlsx", "csv", "tsv"].includes(ext)) return "xlsx";
  if (["md", "mdx", "markdown"].includes(ext)) return "markdown";
  if (
    [
      "js",
      "jsx",
      "ts",
      "tsx",
      "css",
      "py",
      "json",
      "html",
      "htm",
      "xml",
      "sql",
      "go",
      "rs",
      "java",
      "c",
      "cpp",
      "sh",
      "vue",
      "php",
      "yml",
      "toml",
      "yaml",
      "swift",
      "kt",
      "rb",
      "h",
      "svg",
    ].includes(ext)
  )
    return "code";
  if (mime.startsWith("text/") || ["txt", "log"].includes(ext)) return "text";
  return "other";
}
export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.ceil(bytes / 1024) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}
