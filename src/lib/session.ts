import { api, warn } from "./api";
import { flushAll } from "./sync";
import { useRuntime } from "@/stores/runtime";
import { stop } from "@/stores/chat";

export function localPath(value: string | null) {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\p{Cc}]/u.test(value)) return "/";
  try {
    const u = new URL(value, location.origin);
    if (
      u.origin !== location.origin ||
      u.pathname.startsWith("//") ||
      /^\/(?:login|register|api)(?:\/|$)/.test(u.pathname)
    )
      return "/";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}
export function dismissLogin() {
  if (useRuntime.getState().actor || location.pathname !== "/") location.replace("/");
  else useRuntime.setState({ auth: null });
}
export async function logout() {
  try {
    stop();
    await flushAll();
    await api("auth/logout", "POST");
    location.replace("/");
  } catch (e) {
    warn(e);
  }
}
