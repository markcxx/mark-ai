import type { ModelChecks } from "../../shared/model-checks";
import { useMemo } from "react";
import { create } from "zustand";
import type { ModelGroup } from "../../shared/model-identity";
import type { Provider } from "@/data/providers";
import type { Facilities } from "@/lib/api";
import { useSettings } from "./settings";

export type Registry = {
  revision: number;
  facilities: Facilities;
  providers: ModelGroup[];
  channels: Provider[];
  checks: ModelChecks;
  routes: Record<string, string[]>;
  adminLoaded: boolean;
  bindings?: Pick<Facilities, "title" | "translation">;
  selectedId: string;
  hidden: string[];
  excluded: string[];
};
export const useProviders = create<Registry>(() => ({
  revision: 0,
  facilities: {
    revision: 0,
    translation: "",
    title: "",
    speech: { provider: "", model: "", voice: "", language: "Auto", configured: false },
    search: { tavily: false, firecrawl: false },
  },
  providers: [],
  channels: [],
  checks: {},
  routes: {},
  adminLoaded: false,
  selectedId: "",
  hidden: [],
  excluded: [],
}));

// A personal preference can narrow the administrator's catalog but never publish a model.
export function availableModels({ providers, hidden, excluded }: Registry) {
  const list = providers
    .filter((p) => !hidden.includes(p.id))
    .flatMap((p) => p.models.filter((m) => !excluded.includes(m.id)));
  return list;
}
export function useAvailableModels() {
  const state = useProviders();
  return useMemo(() => availableModels(state), [state]);
}
export function accessibleModel(id?: string) {
  const fallback = useSettings.getState().defaultModel;
  return id && availableModels(useProviders.getState()).some((m) => m.id === id) ? id : fallback;
}
export function useModelFallback() {
  const available = useAvailableModels();
  const siteModel = useProviders((s) => s.facilities.autoModel);
  const fallback = useSettings((s) => (s.startWithAuto && siteModel) || s.defaultModel);
  return (id?: string) => (id && available.some((m) => m.id === id) ? id : fallback);
}
