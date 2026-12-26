import { openFence, closesFence } from "./fences";
import remend from "remend";
import type { Source } from "./types";

/** Only repair an unfinished chunk. Partial citation IDs are never user-facing. */
export function streamingText(text: string) {
  const visible = text.replace(/\[\d*($|\](?:\([^)]*)?$)/, "");
  return remend(visible, { linkMode: "text-only", inlineKatex: true });
}

export function externalCitations(text: string, sources: Source[]) {
  return text.replace(/\[(\d+)\]\(#ref-([\w-]+)\)/g, (_match, n, id) => {
    const source = sources.find((s) => s.id === id);
    return source ? "[" + n + "](" + source.url + ")" : "";
  });
}

// Preserve literal text in code fences. Other lines follow the supported Markdown syntax.
export function plainText(text: string, skipCode = false) {
  let marker = "";
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    if (marker) {
      if (closesFence(line, marker)) marker = "";
      else if (!skipCode) lines.push(line);
      continue;
    }
    const opening = openFence(line);
    if (opening) {
      marker = opening.marker;
      continue;
    }
    if (/^\|[- :|]+\|$/.test(line)) continue;
    const content = line
      .replace(/^(?:#{1,6}|>)\s+/, "")
      .replace(/\s?\[\d+\]\(#ref-[\w-]+\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/(\*{1,2}|\x60|~~)(.*?)\1/g, "$2");
    lines.push(
      content.startsWith("|")
        ? content
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((s) => s.trim())
            .join("\t")
        : content,
    );
  }
  return lines.join("\n").trim();
}
