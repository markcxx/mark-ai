import { create } from "zustand";
import { useSettings } from "./settings";
import { useAssistants } from "./assistants";

export type Memory = {
  id: string;
  category: string;
  text: string;
  active: boolean;
  assistant?: string;
};
export const memoryKinds = ["工作", "表达偏好", "个人", "学习"] as const;
const items: Memory[] = [];
export const useMemories = create(() => ({ items }));
export function saveMemory(memory: Memory) {
  useMemories.setState((s) => ({
    items: s.items.some((m) => m.id === memory.id)
      ? s.items.map((m) => (m.id === memory.id ? memory : m))
      : [memory, ...s.items],
  }));
}
export function dropMemory(id: string) {
  useMemories.setState((s) => ({ items: s.items.filter((m) => m.id !== id) }));
}
export function selectMemory(items: Memory[], effort: string, assistant = "mark", shared = true) {
  const limit = effort === "low" ? 1 : effort === "medium" ? 3 : Infinity;
  return items
    .filter((m) => m.active && (shared || (m.assistant || "mark") === assistant))
    .slice(0, limit);
}
export function useActiveMemory(agentId: string) {
  const enabled = useSettings((s) => s.remember);
  const effort = useSettings((s) => s.memoryEffort);
  const shared = useSettings((s) => s.sharedMemory);
  const allowed = useAssistants((s) => s.items.find((a) => a.id === agentId)?.memory !== false);
  const all = useMemories((s) => s.items);
  return enabled && allowed ? selectMemory(all, effort, agentId, shared) : [];
}
