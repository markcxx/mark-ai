import { create } from "zustand";
import { initialPrefs, tools } from "@/data/catalog";
import type { Preferences, ToolId } from "@/lib/types";

export const useSettings = create<
  Preferences & { installed: ToolId[]; appearanceRevision: number }
>(() => ({ ...initialPrefs, appearanceRevision: 5, installed: tools.map((t) => t.id) }));
export function setPrefs(patch: Partial<Preferences>) {
  const { installed } = useSettings.getState();
  if (patch.defaultSearch && !installed.includes("web")) {
    useSettings.setState({ ...patch, installed: [...installed, "web"] });
  } else useSettings.setState(patch);
}
export function favorite(id: string) {
  const { favorites } = useSettings.getState();
  setPrefs({
    favorites: favorites.includes(id) ? favorites.filter((k) => k !== id) : [...favorites, id],
  });
}
