import type { ChatOptions, ToolId } from "./types";
import type { PersonalSkill } from "@/stores/skills";

export function commandAt(text: string, caret: number) {
  if (caret < 0) return null;
  const match = text
    .slice(0, caret)
    .match(/(?:^|\s|[，。！；：、（【])([/@])([^@/\s，。！；：、（）【】]{0,40})$/u);
  if (!match) return null;
  const search = match[2];
  return {
    trigger: match[1],
    search: search.toLowerCase(),
    start: caret - search.length - 1,
    end: caret,
  };
}

export function replaceCommand(
  text: string,
  range: { start: number; end: number },
  insertion = "",
) {
  const before = text.slice(0, range.start);
  const after = text.slice(range.end);
  const gap = insertion && !/^\s/.test(after) ? " " : "";
  const suffix = !insertion && (!before || /\s$/.test(before)) ? after.replace(/^ /, "") : after;
  return {
    text: before + insertion + gap + suffix,
    caret: before.length + insertion.length + gap.length,
  };
}

type Available = { installed: ToolId[]; custom: PersonalSkill[] };
export function consumeCommands(
  value: string,
  options: ChatOptions,
  { installed, custom }: Available,
) {
  // Only commands at the start followed by whitespace. URLs, file paths and code stay literal.
  let text = value,
    next = options;
  while (text.startsWith("/")) {
    const match = /^\/([\w-]{1,32})[ \t\n]+/.exec(text);
    if (!match) break;
    const cmd = match[1].toLowerCase();
    const id = installed.find((t) => t === cmd);
    const skill = custom.find((k) => k.command.toLowerCase() === cmd);
    if (skill) next = { ...next, personal: [...new Set([...(next.personal || []), skill.id])] };
    else if (id === "web") next = { ...next, web: true, searchMode: next.searchMode ?? "auto" };
    else if (id) next = { ...next, tools: [...new Set([...next.tools, id])] };
    else break;
    text = text.slice(match[0].length);
  }
  return { text, options: next, consumed: value.length - text.length };
}
