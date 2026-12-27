import { toast } from "sonner";
import type { ModelGroup } from "../../shared/model-identity";
import type { Provider } from "@/data/providers";
import type { WorkspaceFile } from "./types";
import type { Announcement } from "@/stores/inbox";
import type { Actor } from "../../shared/account";
export type { Actor };
export type Facilities = {
  autoModel?: string;
  router?: string;
  routerDefault?: string;
  revision: number;
  analysis?: boolean;
  keyCounts?: Record<"tavily" | "firecrawl" | "speech" | "analysis", number>;
  translation: string;
  title: string;
  speech: {
    provider: string;
    model: string;
    voice: string;
    language: string;
    configured: boolean;
    endpoint?: string;
  };
  search: { tavily: boolean; firecrawl: boolean };
};
export type Catalog = {
  routes?: Record<string, string[]>;
  checks?: import("../../shared/model-checks").ModelChecks;
  revision: number;
  providers: ModelGroup[];
  facilities: Facilities;
  channels?: Provider[];
  bindings?: Pick<Facilities, "title" | "translation">;
};
export type Usage = {
  model: string;
  kind: string;
  input: number;
  output: number;
  time: number;
  duration: number;
};
export type Saved = { id: string; revision: number; data: Record<string, unknown> };
export type DirectoryInfo = {
  mode: "open" | "waitlist" | "closed";
  requireMessage?: boolean;
  providers: string[];
  mail: boolean;
};
export type Bootstrap = {
  fileLimits?: import("../../shared/files").FileLimits;
  directory: DirectoryInfo | null;
  actor: Actor | null;
  local: boolean;
  registration: boolean;
  catalog: Catalog;
  files: WorkspaceFile[];
  posts: Announcement[];
  usage: Usage[];
  docs: Saved[];
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export function errorText(e: unknown) {
  return e instanceof ApiError
    ? e.message
    : e instanceof Error && e.name === "AbortError"
      ? "已取消请求"
      : "暂时无法连接工作台，请检查网络后重试";
}
export const warn = (e: unknown) => {
  toast.error(errorText(e));
};
let workspaceAccount = "";
export function bindWorkspaceAccount(id?: string) {
  workspaceAccount = id ? encodeURIComponent(id) : "";
}
export async function request(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
  keepalive = false,
) {
  const multipart = data instanceof FormData;
  const res = await fetch("/api/" + path, {
    method,
    signal,
    keepalive,
    cache: "no-store",
    headers: {
      "X-MarkAI": "workspace",
      ...(workspaceAccount ? { "X-MarkAI-Account": workspaceAccount } : {}),
      ...(data !== undefined && !multipart ? { "Content-Type": "application/json" } : {}),
    },
    body: multipart ? data : data !== undefined ? JSON.stringify(data) : undefined,
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("auth/"))
      window.dispatchEvent(new Event("markai:login"));
    throw new ApiError(detail?.message || "服务暂时不可用，请稍后再试", res.status);
  }
  return res;
}
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
  keepalive = false,
): Promise<T> {
  const res = await request(path, method, data, signal, keepalive);
  if (!res.headers.get("content-type")?.includes("json"))
    throw new ApiError("请启动 MarkAI 工作台服务再打开页面", 503);
  return res.json();
}
