import { bundledThemesInfo } from "shiki/themes";
import { pierreThemes } from "./pierre";
import type { ThemeRegistration } from "shiki";

const names: Record<string, string> = { github: "GitHub", pine: "Pine", rose: "Rosé" };
export const prettyName = (id: string) =>
  id
    .split("-")
    .map((s) => names[s] ?? s[0].toUpperCase() + s.slice(1))
    .join(" ");
export const codeThemes = [
  ...bundledThemesInfo.map((t) => ({ id: t.id, name: t.displayName, dark: t.type === "dark" })),
  ...Object.keys(pierreThemes).map((id) => ({
    id,
    name: prettyName(id),
    dark: id.includes("dark"),
  })),
].sort((a, b) => a.id.localeCompare(b.id));
export const resolveCodeTheme = (theme: string, isDark: boolean) => {
  if (theme === "solarized") return isDark ? "solarized-dark" : "solarized-light";
  return codeThemes.some((t) => t.id === theme) ? theme : isDark ? "github-dark" : "github-light";
};
export async function loadTheme(id: string): Promise<ThemeRegistration> {
  if (Object.hasOwn(pierreThemes, id)) {
    const module = await pierreThemes[id as keyof typeof pierreThemes]();
    return structuredClone(module.default) as unknown as ThemeRegistration;
  }
  const theme = bundledThemesInfo.find((t) => t.id === id);
  if (!theme) throw new Error("找不到所选主题");
  return (await theme.import()).default;
}
