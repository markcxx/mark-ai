import type { WorkspaceFile } from "./types";

export type PreviewSheet = { title: string; rows: string[][] };
export type WordLine = {
  kind: "paragraph";
  level: number;
  bullet: boolean;
  centered: boolean;
  runs: { text: string; bold: boolean; italic: boolean }[];
};
export type WordBlock =
  WordLine | { kind: "image"; url: string; name: string } | { kind: "table"; rows: string[][] };
export type OfficePreview =
  | { kind: "document"; blocks: WordBlock[]; content: string }
  | { kind: "workbook"; sheets: PreviewSheet[] };
const MB = 1024 * 1024;
export class PreviewError extends Error {}

// The preview parses uploaded bytes in the browser. Only the open tab owns object URLs for embedded pictures.
export async function readOfficePreview(
  file: WorkspaceFile,
  signal: AbortSignal,
  objectUrl: (data: Blob) => string,
): Promise<OfficePreview> {
  if (!file.url?.startsWith("blob:") && !file.url?.startsWith("/api/files/"))
    throw new PreviewError("文件已过期，请重新添加。");
  const response = await fetch(file.url, { signal });
  if (!response.ok) throw new PreviewError("文件已移除或无法读取");
  const blob = await response.blob();
  if (blob.size > 16 * MB)
    throw new PreviewError("本地预览支持 16 MB 以内的文档。请下载后在本机打开。");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  signal.throwIfAborted();
  if (/\.(csv|tsv)$/i.test(file.name)) {
    const { default: csv } = await import("papaparse");
    const utf8 = new TextDecoder().decode(bytes);
    const input = utf8.includes("�") ? new TextDecoder("gb18030").decode(bytes) : utf8;
    const { data } = csv.parse<string[]>(input, {
      skipEmptyLines: true,
      delimiter: /\.tsv$/i.test(file.name) ? "\t" : "",
    });
    return { kind: "workbook", sheets: [sheet(file.name, data)] };
  }
  const { unzipSync } = await import("fflate");
  let budget = 40 * MB;
  const parts = unzipSync(bytes, {
    filter(entry) {
      budget -= entry.originalSize;
      if (budget < 0) throw new PreviewError("文档内容较多，本地预览无法载入。请下载后打开。");
      return (
        file.kind === "docx" &&
        (entry.name === "word/document.xml" ||
          entry.name === "word/_rels/document.xml.rels" ||
          /^word\/media\/[^/]+\.(png|jpe?g|gif|webp)$/i.test(entry.name))
      );
    },
  });
  if (file.kind === "docx") return readWord(parts, objectUrl);
  const { default: readWorkbook } = await import("read-excel-file/browser");
  const data = await readWorkbook(blob);
  signal.throwIfAborted();
  return { kind: "workbook", sheets: data.map(({ sheet: title, data }) => sheet(title, data)) };
}

function sheet(title: string, rows: unknown[][]): PreviewSheet {
  const columns = rows.reduce((max, row) => Math.max(max, row.length), 0);
  if (columns > 160 || rows.length > 25000 || columns * rows.length > 500000)
    throw new PreviewError("表格超出本地预览范围，请下载工作簿查看全部内容。");
  const formatted = rows.map((row) =>
    Array.from({ length: columns }, (_, index) => {
      const value = row[index];
      return value instanceof Date
        ? value
            .toISOString()
            .replace("T", " ")
            .replace(/( 00:00:00)?\.000Z$/, "")
        : String(value ?? "");
    }),
  );
  return { title, rows: formatted };
}
function parseXml(data: Uint8Array) {
  const text = new TextDecoder().decode(data);
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.getElementsByTagName("parsererror").length)
    throw new PreviewError("文档结构异常，请在本机重新保存后再添加。");
  return xml;
}
const all = (node: Element | Document, tag: string) =>
  Array.from(node.getElementsByTagNameNS("*", tag));
const attr = (node: Element | undefined, name: string) =>
  Array.from(node?.attributes ?? []).find((a) => a.localName === name)?.value;
const has = (node: Element, flag: string) => {
  const el = all(node, flag)[0];
  return !!el && !["false", "0", "off"].includes(attr(el, "val") ?? "");
};
function readLine(node: Element): WordLine {
  const style = attr(all(node, "pStyle")[0], "val") ?? "";
  const title = style.match(/^(?:heading|标题)?\s*([1-3])$/i);
  const level = /^(title|标题)$/i.test(style) ? 1 : title ? Number(title[1]) : 0;
  const runs = all(node, "r")
    .map((run) => ({
      bold: has(run, "b"),
      italic: has(run, "i"),
      text: Array.from(run.children)
        .map((c) =>
          c.localName === "t"
            ? c.textContent
            : c.localName === "tab"
              ? "\t"
              : c.localName === "br"
                ? "\n"
                : "",
        )
        .join(""),
    }))
    .filter((r) => r.text);
  return {
    kind: "paragraph",
    level,
    runs,
    bullet: !!all(node, "numPr").length,
    centered: attr(all(node, "jc")[0], "val") === "center",
  };
}

function readWord(
  parts: Record<string, Uint8Array>,
  objectUrl: (data: Blob) => string,
): OfficePreview {
  const main = parts["word/document.xml"];
  if (!main) throw new PreviewError("未找到文档正文，请确认文件为有效的 .docx 文档。");
  const body = all(parseXml(main), "body")[0];
  const rels = parts["word/_rels/document.xml.rels"];
  const media = new Map<string, string>();
  if (rels)
    for (const rel of all(parseXml(rels), "Relationship")) {
      const path = rel.getAttribute("Target") ?? "";
      const resolved = path.startsWith("/") ? path.slice(1) : "word/" + path;
      const data = parts[resolved];
      const ext = path.split(".").at(-1)?.toLowerCase();
      if (!resolved.startsWith("word/media/") || !data || !ext) continue;
      media.set(
        rel.getAttribute("Id")!,
        objectUrl(
          new Blob([Uint8Array.from(data)], { type: "image/" + (ext === "jpg" ? "jpeg" : ext) }),
        ),
      );
    }
  const blocks: WordBlock[] = [];
  const lines: string[] = [];
  for (const node of Array.from(body?.children ?? [])) {
    if (node.localName === "tbl") {
      const rows = all(node, "tr").map((tr) =>
        all(tr, "tc").map((cell) =>
          all(cell, "t")
            .map((t) => t.textContent)
            .join(""),
        ),
      );
      blocks.push({ kind: "table", rows });
      lines.push(rows.map((row) => row.join("\t")).join("\n"));
      continue;
    }
    if (node.localName !== "p") continue;
    const line = readLine(node);
    if (line.runs.length) {
      blocks.push(line);
      lines.push(
        (line.level ? "#".repeat(line.level) + " " : line.bullet ? "- " : "") +
          line.runs.map((r) => r.text).join(""),
      );
    }
    for (const image of all(node, "blip")) {
      const url = media.get(attr(image, "embed") ?? "");
      if (url)
        blocks.push({
          kind: "image",
          url,
          name: attr(all(node, "docPr")[0], "descr") ?? "文档插图",
        });
    }
  }
  if (!blocks.length) throw new PreviewError("此文档没有可预览的正文。");
  return { kind: "document", blocks, content: lines.join("\n\n") };
}
