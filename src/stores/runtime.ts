import { create } from "zustand";
import { api, type Actor, type DirectoryInfo, type Usage } from "@/lib/api";

interface Runtime {
  fileLimits?: import("../../shared/files").FileLimits;
  directory: DirectoryInfo | null;
  actor: Actor | null;
  admin: boolean;
  local: boolean;
  registration: boolean;
  usage: Usage[];
  sync: "ready" | "saving" | "error";
  auth: "login" | "register" | null;
}
export const useRuntime = create<Runtime>()(() => ({
  directory: null,
  actor: null,
  admin: false,
  local: false,
  registration: false,
  usage: [],
  sync: "ready",
  auth: null,
}));
export function requireAccount() {
  if (useRuntime.getState().actor) return true;
  useRuntime.setState({ auth: "login" });
  return false;
}
export async function refreshUsage() {
  if (!useRuntime.getState().actor) return;
  const usage = await api<Usage[]>("usage");
  useRuntime.setState({ usage });
}
