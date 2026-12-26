import { renderMermaidSVG, THEMES, fromShikiTheme } from "beautiful-mermaid";
import DOMPurify from "dompurify";
import { loadTheme, resolveCodeTheme } from "./renderThemes";

export const diagramNames = Object.keys(THEMES);
export async function diagramPalette(name: string, dark: boolean) {
  if (!name || name === "normal")
    return dark
      ? { bg: "#191a1c", fg: "#eeeeef", accent: "#9fb4fe" }
      : { bg: "#ffffff", fg: "#25262a", accent: "#3964db" };
  if (Object.hasOwn(THEMES, name)) return THEMES[name];
  return fromShikiTheme(await loadTheme(resolveCodeTheme(name, dark)));
}
export async function diagramSvg(source: string, name: string, dark: boolean) {
  if (!source.trim() || source.length > 30000 || source.split("\n").length > 450)
    throw Error("请缩短图表后再预览");
  const palette = await diagramPalette(name, dark);
  const trimmed = source.trim();
  let raw: string;
  if (/%%\s*\{|^---|<(?:script|iframe|object|img|svg|embed|style)\b|javascript:/im.test(trimmed))
    throw Error("不支持图中嵌入的指令");
  const flow = /^(?:flowchart|graph)\b/i.test(trimmed);
  // The lightweight renderer accepts labelled arrows in pipe form only.
  const normalized = flow
    ? trimmed.replace(
        /--[ \t]*([^|<>\n-][^|<>\n-]{0,65}?)[ \t]*-->/g,
        (_all: string, label: string) => " -->|" + label.trim() + "| ",
      )
    : trimmed;
  raw = "";
  if (
    /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|xychart(?:-beta)?)\b/i.test(
      trimmed,
    )
  ) {
    try {
      raw = renderMermaidSVG(normalized, {
        ...palette,
        font: "system-ui",
        padding: 22,
        layerSpacing: 32,
      });
      const links = flow ? (normalized.match(/-->|==>|-\.->/g)?.length ?? 0) : 0;
      if (links > (raw.match(/class="edge"/g)?.length ?? 0)) raw = "";
    } catch {
      /* Retry unsupported syntax with Mermaid below. */
    }
  }
  if (!raw) {
    const { default: mermaid } = await import("mermaid");
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      theme: dark ? "dark" : "base",
      themeVariables: {
        primaryColor: palette.bg,
        primaryTextColor: palette.fg,
        lineColor: palette.fg,
        primaryBorderColor: palette.accent ?? palette.fg,
        background: palette.bg,
      },
    });
    raw = (await mermaid.render("chart" + crypto.randomUUID().replaceAll("-", ""), trimmed)).svg;
  }
  const svg = DOMPurify.sanitize(raw.replace(/@import[^;]*;/g, ""), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["script", "foreignObject", "image", "a"],
    FORBID_ATTR: ["href", "xlink:href"],
  });
  return {
    svg,
    bg: palette.bg,
    src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
  };
}
