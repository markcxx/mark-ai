import { create } from "zustand";

export const sampling = {
  temperature: 0.7,
  topP: 1,
  frequencyPenalty: 0,
  presencePenalty: 0,
  maxOutput: 8192,
  history: 20,
  compressAt: 80,
};
export const generationDefaults = {
  ...sampling,
  profile: "balanced",
  limitTurns: false,
  autoCompress: true,
  stream: true,
  systemPrompt: "",
  customTools: {} as Record<string, string>,
  toolBehavior: {} as Record<string, string>,
  toolHints: {} as Record<string, string>,
  tasks: {} as Record<string, string>,
  offTasks: [] as string[],
  searchLocale: "auto",
  searchPeriod: "all",
  searchResultCount: 6,
  searchRegion: "auto",
  searchImages: true,
  sourcePreview: true,
  openSources: false,
  searchMethod: "auto",
  blockedSites: "",
  preferredSites: "",
  citations: "number",
  reasoningEffort: "medium" as "low" | "medium" | "high",
  responseFormat: "text" as "text" | "json",
  seed: "",
  stopSequences: "",
  autoFetchWeb: true,
  searchCacheTtl: "15" as "0" | "15" | "60" | "360",
  toolTimeout: "60" as "15" | "30" | "60" | "180",
  autoRouteMode: "balanced" as "quality" | "balanced" | "speed",
  intentRouting: true,
  autoVisionRoute: true,
  autoLongCtxRoute: true,
};
export type Generation = typeof generationDefaults;
export const useGeneration = create<Generation>(() => generationDefaults);
export const setGeneration = (value: Partial<Generation>) => useGeneration.setState(value);
export function setTask(key: string, model: string) {
  useGeneration.setState((s) => ({ tasks: { ...s.tasks, [key]: model } }));
}
export function allowTask(key: string, value: boolean) {
  useGeneration.setState((s) => ({
    offTasks: value ? s.offTasks.filter((item) => item !== key) : [...s.offTasks, key],
  }));
}
