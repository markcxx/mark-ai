import { useRuntime, requireAccount } from "@/stores/runtime";
import { create } from "zustand";
import { ui, useView } from "./ui";

export const settingsPages = [
  "personal",
  "appearance",
  "conversation",
  "rendering",
  "personalize",
  "shortcuts",
  "notifications",
  "security",
  "usage",
  "providers",
  "models",
  "services",
  "tools",
  "voice",
  "memory",
  "web",
  "labs",
  "stats",
  "labels",
  "storage",
  "trash",
  "devices",
  "advanced",
  "shares",
  "about",
] as const;
export const adminPages = [
  "overview",
  "providers",
  "catalog",
  "facilities",
  "members",
  "events",
  "announcement",
] as const;
export type SettingsPage = (typeof settingsPages)[number];
export type AdminPage = (typeof adminPages)[number];
export type StudioRoute =
  | { scope: "settings"; page: SettingsPage; target?: string }
  | { scope: "admin"; page: AdminPage; target?: string };

function currentRoute(): StudioRoute | null {
  if (typeof window === "undefined") return null;
  const path = location.pathname;
  const [, scope, section] = path.split("?")[0].split("/");
  const target = new URLSearchParams(location.search).get("setting") || undefined;
  if (scope === "settings")
    return { scope, target, page: settingsPages.find((s) => s === section) ?? "appearance" };
  if (scope === "admin")
    return { scope, target, page: adminPages.find((s) => s === section) ?? "overview" };
  return null;
}

export const useStudio = create<{ route: StudioRoute | null }>(() => ({ route: currentRoute() }));

let workspacePath = "";
function canVisit(route: StudioRoute | null) {
  return !route || (requireAccount() && (route.scope !== "admin" || useRuntime.getState().admin));
}
function activate(route: StudioRoute | null) {
  if (!canVisit(route)) route = null;
  ui.show(null);
  useView.setState({ drawer: false });
  useStudio.setState({ route });
  if (!route) document.title = "MarkAI · 对话工作台";
}

export function pageUrl(route: StudioRoute | null) {
  const path = route
    ? "/" +
      route.scope +
      "/" +
      route.page +
      (route.target ? "?setting=" + encodeURIComponent(route.target) : "")
    : "/";
  return path;
}

export function goTo(route: StudioRoute | null) {
  if (!canVisit(route)) return;
  const current = useStudio.getState().route;
  if (
    current?.scope !== route?.scope ||
    current?.page !== route?.page ||
    current?.target !== route?.target
  ) {
    if (!current && route) workspacePath = location.pathname + location.search;
    history.pushState(null, "", (!route && workspacePath) || pageUrl(route));
  }
  activate(route);
}
export function openSettings(page: SettingsPage = "appearance") {
  goTo({ scope: "settings", page });
}
export function openAdmin(page: AdminPage = "providers") {
  goTo({ scope: "admin", page });
}
export function leaveStudio() {
  goTo(null);
}
export function listenForNavigation() {
  const sync = () => activate(currentRoute());
  window.addEventListener("popstate", sync);
  return () => window.removeEventListener("popstate", sync);
}
