import type { Source } from "./types";

// Keep excerpts readable without interpreting any markup from the search engine.
export function excerpt(text: string) {
  return text
    .slice(0, 2000)
    .replace(/!\[[^\]]{0,300}\]\([^)]{0,600}\)/g, " ")
    .replace(/\[([^\]]{1,300})\]\([^)]{1,600}\)/g, "$1")
    .replace(/<[^>]{1,140}>/g, " ")
    .replace(/(?:^|\s)(?:[#]{1,6}|[-+*>])\s+/g, " ")
    .replace(/\x60+|\*{2,}|_{2,}/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const tints = ["#406fbb", "#ca5b32", "#2b836e", "#7657ae", "#1a798b", "#c04670", "#38508c"];
export function domainTint(source: Source) {
  if (source.color && source.color !== "#71717a") return source.color;
  let code = 0;
  for (const letter of source.site) code = (code * 31 + letter.charCodeAt(0)) >>> 0;
  return tints[code % tints.length];
}

export function readableSite(source: Source) {
  const host = new URL(source.url).hostname.replace(/^www\./, "");
  return source.site && host !== source.site ? source.site + " · " + host : host;
}
