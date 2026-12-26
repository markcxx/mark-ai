/** Precompute menu swatches so browsing themes never downloads 75 grammars or themes. */
import { writeFile } from "node:fs/promises";
import { THEMES, fromShikiTheme } from "beautiful-mermaid";
import { codeThemes, loadTheme } from "../src/lib/renderThemes";
import { tokenize } from "../src/lib/highlight";

const code: Record<string, string[]> = {};
const diagram: Record<string, string[]> = {};
for (const { id } of codeThemes) {
  const { bg, fg, tokens } = await tokenize('const title = greet("MarkAI") + 1', "typescript", id);
  if (!bg || !fg) throw new Error("主题缺少前景或背景 " + id);
  const samples = ["const", "greet", '"MarkAI"'].map(
    (word) => tokens[0].find((t) => t.content.trim() === word)?.color,
  );
  const colors = [...new Set(tokens[0].map((t) => t.color).filter((v) => v && v !== fg))];
  code[id] = [bg, ...samples.map((color, i) => color ?? colors[i] ?? fg), fg];
  const palette = fromShikiTheme(await loadTheme(id));
  diagram[id] = [palette.bg, palette.fg, palette.accent || palette.line || palette.fg];
}
for (const [id, palette] of Object.entries(THEMES)) {
  diagram[id] = [palette.bg, palette.fg, palette.accent || palette.line || palette.fg];
}
await writeFile(
  new URL("../src/data/theme-preview.json", import.meta.url),
  JSON.stringify({ code, diagram }) + "\n",
);
