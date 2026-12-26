import { useRuntime } from "@/stores/runtime";
import { useEffect } from "react";
import { beginTopic, goHome, openThread, useChat } from "@/stores/chat";
import { ui, useView, type AgentSection } from "@/stores/ui";
import { useAssistants } from "@/stores/assistants";
import { useStudio } from "@/stores/studio";

export function useCurrentAgent() {
  const id = useChat((s) => s.assistant);
  return useAssistants((s) => s.items.find((a) => a.id === id));
}
export function switchAgent(id: string) {
  const section = useView.getState().section;
  beginTopic(id, false);
  if (section === "profile" || section === "topics" || section === "skills") ui.section(section);
}
const agentPages: AgentSection[] = ["chat", "profile", "skills", "topics"];
export function readAgentUrl() {
  const [, scope, id, sub] = location.pathname.split("/");
  if (scope === "files" || scope === "models" || scope === "tools" || scope === "rankings") {
    ui.navigate(scope);
    return;
  }
  if (scope === "admin" || scope === "settings") return;
  if (useView.getState().view !== "chats") ui.navigate("chats");
  if (!useRuntime.getState().actor) return;
  if (scope === "c" && id) {
    openThread(id);
    return;
  }
  if (scope !== "agent") {
    if (useChat.getState().assistant !== "mark" || useChat.getState().activeId !== "new") goHome();
    return;
  }
  if (!useAssistants.getState().items.some((a) => a.id === id)) {
    goHome();
    return;
  }
  const thread = sub && useChat.getState().threads.find((t) => t.assistant === id && t.id === sub);
  if (thread) openThread(thread.id);
  else {
    beginTopic(id, false);
    const section = agentPages.find((page) => page === sub);
    if (section) ui.section(section);
  }
}
export function useAgentWorkspace() {
  const agent = useCurrentAgent();
  const activeId = useChat((s) => s.activeId);
  const section = useView((s) => s.section);
  const view = useView((s) => s.view);
  const auth = useRuntime((s) => s.auth);
  const studio = useStudio((s) => s.route);
  useEffect(() => {
    const sync = () => readAgentUrl();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    if (studio || auth) return;
    const current = location.pathname;
    const target = section !== "chat" ? section : activeId === "new" ? "" : activeId;
    const next =
      view !== "chats"
        ? "/" + view
        : agent
          ? "/agent/" + agent.id + (target ? "/" + target : "")
          : activeId !== "new"
            ? "/c/" + activeId
            : "/";
    const heading =
      view !== "chats"
        ? { files: "文件库", models: "模型库", tools: "技能中心", rankings: "模型排名" }[view]
        : agent?.name;
    document.title = heading ? heading + " · MarkAI" : "MarkAI";
    if (current !== next) history.pushState(null, "", next);
  }, [activeId, agent, section, studio, view, auth]);
}
