import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { actor, isAdmin } from "./auth";
import { ensure, RequestError } from "./errors";
import type { Image } from "./ai/wire";
import { maxFileSize, type Library, type Stored } from "./storage/files";

export function registerFiles(app: FastifyInstance) {
  app.get("/api/files", async (req) => app.library(actor(req).id).list());
  app.post(
    "/api/profile/avatar",
    { config: { rateLimit: { max: 12, timeWindow: "1 minute" } } },
    async (req) => {
      const user = actor(req);
      const { maxAvatar, sharedAvatar } = app.library(user.id).limits;
      const upload = await req.file({ limits: { files: 1, fileSize: maxAvatar } });
      ensure(upload && upload.mimetype === "image/png", "请重新选择头像");
      const source = await upload.toBuffer();
      ensure(!upload.file.truncated && source.length <= maxAvatar, "头像过大", 413);
      const { default: sharp } = await import("sharp");
      const avatar = await sharp(source, { limitInputPixels: 1024 * 1024 })
        .metadata()
        .catch(() => null);
      ensure(
        avatar?.format === "png" &&
          avatar.width === avatar.height &&
          avatar.width > 0 &&
          source.length,
        "请选择有效的头像图片",
      );
      // Reject mislabeled content and discard metadata before publishing.
      const bytes = await sharp(source, { limitInputPixels: 1024 * 1024 })
        .resize(256, 256)
        .webp({ quality: 90 })
        .toBuffer()
        .catch(() => null);
      ensure(bytes, "图片损坏，请重新选择");
      ensure(sharedAvatar, "头像存储暂不可用，请联系管理员检查 R2 配置", 503);
      return { avatar: await app.archive.updateAvatar(user.id, bytes) };
    },
  );
  app.post("/api/files", async (req) => {
    const user = actor(req);
    const upload = await req.file();
    ensure(upload, "请选择一个文件");
    const bytes = await upload.toBuffer();
    ensure(!upload.file.truncated, "单个文件不能大于 32 MB", 413);
    return app
      .library(user.id, isAdmin(user))
      .put(upload.filename, upload.mimetype, bytes, "upload");
  });
  app.post("/api/artifacts", async (req) => {
    const { name, kind, content } = z
      .object({
        name: z.string().min(1).max(240),
        kind: z.enum(["html", "text", "markdown", "code"]),
        content: z.string().min(1).max(1200000),
      })
      .parse(req.body);
    const user = actor(req);
    return app
      .library(user.id, isAdmin(user))
      .put(name, "text/plain", Buffer.from(content), "output", kind);
  });
  const assets = dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  app.get("/api/pdf-assets/:dir/:name", async (req, reply) => {
    const { dir, name } = z
      .object({
        dir: z.enum(["cmaps", "standard_fonts", "wasm"]),
        name: z.string().regex(/^[a-zA-Z0-9_.-]+\.(?:bcmap|ttf|pfb|wasm)$/),
      })
      .parse(req.params);
    const data = await readFile(join(assets, dir, name)).catch(() => null);
    ensure(data, "资源不存在", 404);
    return reply
      .type(name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream")
      .header("Cache-Control", "public, max-age=2592000")
      .send(data);
  });
  const params = z.object({ id: z.string().uuid() });
  app.get("/api/files/:id", async (req, reply) => {
    const library = app.library(actor(req).id);
    const file = await library.get(params.parse(req.params).id);
    const mime =
      file.kind === "image"
        ? file.mime
        : file.kind === "pdf"
          ? "application/pdf"
          : ["code", "markdown", "text", "html"].includes(file.kind)
            ? "text/plain; charset=utf-8"
            : "application/octet-stream";
    const download =
      mime === "application/octet-stream" || !!(req.query as { download?: string }).download;
    reply
      .header(
        "Content-Disposition",
        (download ? "attachment" : "inline") +
          "; filename*=UTF-8''" +
          encodeURIComponent(file.name),
      )
      .header("Content-Security-Policy", "default-src 'none'; sandbox")
      .header("Cross-Origin-Resource-Policy", "same-origin")
      .header("Content-Length", file.size)
      .type(mime);
    return reply.send(await library.read(file));
  });
  app.delete("/api/files/:id", async (req) => {
    ensure(await app.library(actor(req).id).remove(params.parse(req.params).id), "文件已移除", 404);
    return { ok: true };
  });
}

function xmlText(xml: string) {
  return xml
    .replace(/<w:tab[^>]*>/g, "\t")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
}
async function officeText(file: Stored, bytes: Buffer) {
  if (/\.(csv|tsv)$/i.test(file.name)) return bytes.toString("utf8");
  const { unzipSync } = await import("fflate");
  let budget = 40 * 1024 * 1024;
  const xml = unzipSync(bytes, {
    filter(e) {
      budget -= e.originalSize;
      ensure(budget >= 0, "解压内容过大，请拆分文档");
      return e.name === "word/document.xml";
    },
  });
  if (file.kind === "docx") return xmlText(new TextDecoder().decode(xml["word/document.xml"]));
  const { default: read } = await import("read-excel-file/node");
  const sheets = await read(bytes);
  return sheets
    .map((s) => s.sheet + "\n" + s.data.map((row) => row.join("\t")).join("\n"))
    .join("\n");
}
async function pdfText(bytes: Buffer, signal: AbortSignal) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const reader = pdf.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    verbosity: 0,
  });
  try {
    const doc = await reader.promise;
    let text = "";
    for (let i = 1; i <= doc.numPages && text.length <= 400000; i++) {
      signal.throwIfAborted();
      const page = await doc.getPage(i);
      const contents = await page.getTextContent();
      text +=
        contents.items.map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : "") : "")).join("") +
        "\n";
      page.cleanup();
    }
    return text;
  } finally {
    await reader.destroy();
  }
}
export async function readAttachments(library: Library, ids: string[], signal: AbortSignal) {
  let text = "",
    size = 0;
  const images: Image[] = [];
  for (const id of ids) {
    signal.throwIfAborted();
    const file = await library.get(id);
    size += file.size;
    ensure(size <= maxFileSize, "每条消息的附件总大小不能超过 32 MB");
    const bytes = await library.read(file, signal);
    if (file.kind === "image") {
      images.push({ mime: file.mime, data: bytes.toString("base64") });
      continue;
    }
    ensure(file.kind !== "other", "暂不支持读取 " + file.name + "，请转成文本或 PDF");
    let body: string;
    try {
      body =
        file.kind === "pdf"
          ? await pdfText(bytes, signal)
          : ["docx", "xlsx"].includes(file.kind)
            ? await officeText(file, bytes)
            : bytes.toString("utf8");
    } catch (e) {
      if (e instanceof RequestError) throw e;
      throw new RequestError(400, "无法读取 " + file.name + "，请检查文件格式或是否加密");
    }
    ensure(body.trim(), "未能从 " + file.name + " 中提取文字，请改用截图或文字版文档");
    text += "\n\n附件《" + file.name + "》\n" + body;
    ensure(text.length <= 400000, "文件文字量超过 40 万字，请拆分文档或选取需要分析的部分");
  }
  return { text, images };
}
