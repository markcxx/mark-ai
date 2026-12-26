import { api } from "./api";
import { getModel } from "@/data/catalog";
import type { Thread, Turn } from "./types";

const generic = "请帮我看看这些附件。";

export function initialTitle(prompt: string, files: { name: string }[]) {
  const label = files.length && (!prompt || prompt === generic) ? files[0].name : prompt;
  return Array.from(label.trim().replace(/\s+/g, " ")).slice(0, 30).join("") || "新对话";
}

export function normalizeTitle(text: string) {
  const line =
    text
      .trim()
      .split(/\r?\n/)
      .find((s) => s.trim() && !s.trim().startsWith("\x60\x60\x60")) ?? "";
  const value = line
    .replace(/^[#>*\x60\s]+/u, "")
    .replace(/^(?:会话标题|对话标题|标题|title)\s*[:：]\s*/i, "")
    .replace(/^["'“「【《*\x60\s]+|["'”」】》*\x60\s。]+$/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  return /^<[^>]+>|^(?:null|undefined)$/i.test(value)
    ? ""
    : Array.from(value).slice(0, 60).join("");
}

export function titlePrompt(turn: Pick<Turn, "files" | "prompt">) {
  const files = turn.files.map((f) => f.name).join("、");
  return [files && "附件名：" + files, turn.prompt === generic && files ? "" : turn.prompt]
    .filter(Boolean)
    .join("\n")
    .slice(0, 3500);
}

export async function suggestTitle(thread: Thread, choice: string, signal?: AbortSignal) {
  const turn = thread.turns[0];
  const source = turn?.replies[turn.current]?.modelId;
  if (!turn || !source) throw Error("请先完成第一轮对话");
  const follow = choice === "follow" || choice === "message";
  const deadline = AbortSignal.timeout(25000);
  const data = await api<{ text: string }>(
    "assist",
    "POST",
    {
      type: "title",
      text: titlePrompt(turn),
      source,
      choice: follow && getModel(source).image ? "system" : choice,
    },
    signal ? AbortSignal.any([deadline, signal]) : deadline,
  );
  const title = normalizeTitle(data.text);
  if (!title) throw Error("模型未返回标题，请重试");
  return title;
}
