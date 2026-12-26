import { randomUUID } from "node:crypto";
import type { FileKind, WorkspaceFile } from "../../src/lib/types";
import { detectKind, fileSize } from "../../shared/files";

import { ensure } from "../errors";
import type { CloudArchive } from "./cloud";

export const maxFileSize = 32 * 1024 * 1024;
export type Stored = {
  id: string;
  user: string;
  name: string;
  kind: FileKind;
  mime: string;
  size: number;
  created: number;
  origin: "upload" | "output";
  key?: string;
};

export function fileSummary(file: Stored): WorkspaceFile {
  return {
    id: file.id,
    name: file.name,
    kind: file.kind,
    size: fileSize(file.size),
    bytes: file.size,
    createdAt: file.created,
    origin: file.origin,
    url: "/api/files/" + file.id,
    cloud: !!file.key,
  };
}

const queues = new Map<string, Promise<unknown>>();
async function ordered<T>(user: string, write: () => Promise<T>) {
  const ready = queues.get(user) ?? Promise.resolve();
  const next = ready.then(write, write);
  queues.set(user, next);
  try {
    return await next;
  } finally {
    if (queues.get(user) === next) queues.delete(user);
  }
}
export function filesFor(user: string, cloud: CloudArchive, admin = false) {
  const limits = {
    maxFile: cloud.settings.maxFile,
    maxTotal: admin ? null : cloud.settings.maxTotal,
    maxAvatar: cloud.settings.maxAvatar,
    cloud: true,
    sharedAvatar: !!cloud.settings.avatars,
  };
  async function list() {
    return (await cloud.list(user)).map(fileSummary);
  }
  const find = (id: string) => cloud.find(user, id);
  async function get(id: string) {
    const file = await find(id);
    ensure(file, "文件已移除或不可访问，请重新上传", 404);
    return file;
  }
  function read(file: Stored, signal?: AbortSignal) {
    ensure(file.user === user, "无法读取该文件", 403);
    ensure(file.key, "找不到文件的云端存储位置", 404);
    return cloud.read(file.key, file.size, signal);
  }
  async function put(
    name: string,
    mime: string,
    bytes: Buffer,
    origin: "upload" | "output",
    kind = detectKind(name, mime),
  ) {
    ensure(
      bytes.length && bytes.length <= limits.maxFile,
      "文件为空或大于 " + fileSize(limits.maxFile),
    );
    const safeName = name.replace(/[\p{Cc}/\\]/gu, "_").slice(0, 240) || "未命名";
    const file: Stored = {
      user,
      id: randomUUID(),
      name: safeName,
      kind,
      mime,
      size: bytes.length,
      created: Date.now(),
      origin,
    };
    await ordered(user, async () => {
      await cloud.save(file, bytes, limits.maxTotal);
    });
    return { ...fileSummary(file), cloud: true };
  }
  async function remove(id: string) {
    const file = await find(id);
    return file ? cloud.remove(file) : false;
  }
  return { list, get, read, put, remove, limits };
}
export type Library = ReturnType<typeof filesFor>;

declare module "fastify" {
  interface FastifyInstance {
    archive: CloudArchive;
    library: (user: string, admin?: boolean) => Library;
  }
}
