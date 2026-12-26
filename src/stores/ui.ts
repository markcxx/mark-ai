import { requireAccount } from "@/stores/runtime";
import { create } from "zustand";
import type { Modal, Panel, WorkspaceFile } from "@/lib/types";

export type AgentSection = "chat" | "profile" | "skills" | "topics";
export type WorkspaceView = "chats" | "files" | "tools" | "models" | "rankings";
interface ViewState {
  view: WorkspaceView;
  section: AgentSection;
  drawer: boolean;
  modal: Modal | null;
  panel: Panel | null;
  previous: Panel[];
  fileTabs: WorkspaceFile[];
  fullPanel: boolean;
  selectMode: boolean;
  selected: string[];
  find: boolean;
  focusRequest: number;
  scrollTo?: { id: string; time: number };
}

const initialView: ViewState = {
  view: "chats",
  section: "chat",
  drawer: false,
  modal: null,
  panel: null,
  previous: [],
  fileTabs: [],
  fullPanel: false,
  selectMode: false,
  selected: [],
  find: false,
  focusRequest: 0,
};
export const useView = create<ViewState>(() => initialView);
function tabList(tabs: WorkspaceFile[], panel: Panel | null) {
  if (panel?.type !== "file") return tabs;
  const file = panel.file;
  return tabs.some((tab) => tab.id === file.id)
    ? tabs.map((tab) => (tab.id === file.id ? file : tab))
    : [...tabs, file];
}
export function closeFileTab(id: string) {
  useView.setState((s) => {
    const index = s.fileTabs.findIndex((f) => f.id === id);
    const fileTabs = s.fileTabs.filter((f) => f.id !== id);
    if (s.panel?.type !== "file" || s.panel.file.id !== id) return { fileTabs };
    const file = fileTabs[index] ?? fileTabs.at(-1);
    if (file) return { fileTabs, panel: { type: "file" as const, file } };
    return {
      fileTabs,
      panel: s.previous.at(-1) ?? null,
      previous: s.previous.slice(0, -1),
      fullPanel: false,
    };
  });
}
export const ui = {
  reset: () => useView.setState({ ...initialView, scrollTo: undefined }),
  navigate: (view: WorkspaceView) =>
    (view !== "files" || requireAccount()) &&
    useView.setState({ ...initialView, view, scrollTo: undefined }),
  show: (modal: Modal | null) =>
    (!modal || modal.type === "examples" || requireAccount()) &&
    useView.setState({ modal, drawer: false }),
  panel: (panel: Panel | null) =>
    useView.setState((s) => ({
      panel,
      fileTabs: tabList(s.fileTabs, panel),
      previous: [],
      drawer: false,
      fullPanel: false,
      modal: null,
    })),
  replacePanel: (panel: Panel) =>
    useView.setState((s) => ({ panel, fileTabs: tabList(s.fileTabs, panel) })),
  drill: (panel: Panel) =>
    useView.setState((s) => ({
      panel,
      fileTabs: tabList(s.fileTabs, panel),
      previous: s.panel ? [...s.previous, s.panel] : [],
      modal: null,
    })),
  back: () =>
    useView.setState((s) => ({
      panel: s.previous.at(-1) ?? null,
      previous: s.previous.slice(0, -1),
    })),
  section: (section: AgentSection) =>
    (section === "chat" || requireAccount()) &&
    useView.setState({ ...initialView, scrollTo: undefined, section }),
  drawer: (drawer: boolean) => useView.setState({ drawer }),
  expand: () => useView.setState((s) => ({ fullPanel: !s.fullPanel })),
  select: (selected?: string[]) =>
    useView.setState({ selected: selected ?? [], selectMode: !!selected, find: false }),
  toggleSelected: (id: string) =>
    useView.setState((s) => ({
      selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id],
    })),
  focus: () => useView.setState((s) => ({ focusRequest: s.focusRequest + 1 })),
  jump: (id: string) => useView.setState({ scrollTo: { id, time: Date.now() } }),
  find: (find: boolean) => useView.setState({ find }),
};
