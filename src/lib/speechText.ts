import { plainText } from "./answerText";

export function speechPhrases(text: string, skipCode: boolean) {
  const clean = plainText(text, skipCode)
    .replace(/[#*\x60]|\[\d+\]\(.*?\)/g, "")
    .trim();
  const chunks: string[] = [];
  for (const line of clean.match(/[^。！？.!?\n]+[。！？.!?\n]*|[。！？.!?\n]+/gu) ?? []) {
    const chars = Array.from(line);
    for (let start = 0; start < chars.length; start += 420) {
      const next = chars.slice(start, start + 420).join("");
      if (chunks.length && chunks.at(-1)!.length + next.length < 460)
        chunks[chunks.length - 1] += next;
      else chunks.push(next);
    }
  }
  return chunks.filter((t) => t.trim());
}
