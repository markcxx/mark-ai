import type { ChatOptions, Preferences } from "@/lib/types";

export const draftName = "markai:guest-draft";
const options = "markai:guest-options";
const display = ["showSuggestions", "suggestModels", "showRecent", "assistantList"] as const;

export function guestPreferences(): Partial<Preferences> {
  const theme = localStorage.getItem("markai:guest-theme");
  const p: Partial<Preferences> = {
    theme: theme === "dark" || theme === "light" ? theme : "system",
  };
  const placement = localStorage.getItem("markai:guest-guide");
  if (placement === "left" || placement === "right" || placement === "off")
    p.guidePlacement = placement;
  for (const k of display) {
    const value = localStorage.getItem("markai:guest-" + k);
    if (value !== null) p[k] = value === "true";
  }
  return p;
}
export function setGuestPreferences(s: Preferences) {
  localStorage.setItem("markai:guest-theme", s.theme);
  localStorage.setItem("markai:guest-guide", s.guidePlacement);
  for (const key of display) localStorage.setItem("markai:guest-" + key, String(s[key]));
}
export function guestOptions(base: ChatOptions, available: { id: string }[]) {
  const selected = localStorage.getItem("markai:guest-model");
  const [mode, effort] = localStorage.getItem(options)?.split(":") ?? [];
  const restored = { ...base };
  if (mode !== "auto" && selected && available.some((m) => m.id === selected)) {
    restored.modelId = selected;
    restored.autoModel = false;
  }
  if (effort === "auto" || effort === "deep" || effort === "quick") restored.thinking = effort;
  return restored;
}
export function setGuestOptions({ modelId, autoModel, thinking }: ChatOptions) {
  localStorage.setItem("markai:guest-model", modelId);
  localStorage.setItem(options, (autoModel ? "auto" : "manual") + ":" + thinking);
}
