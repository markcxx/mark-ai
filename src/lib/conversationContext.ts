import type { Assistant } from "@/stores/assistants";
import type { Generation } from "@/stores/generation";
import { selectMemory, type Memory } from "@/stores/memories";
import type { PersonalSkill } from "@/stores/skills";
import type { Turn, Preferences, ToolId, ChatOptions } from "./types";
import { replyText } from "./progress";
import { skillInstruction } from "@/data/skillOptions";
import type { ChatRequest } from "../../server/ai/validation";

export function conversationGuidance(
  settings: Preferences,
  g: Generation,
  agent: Assistant | undefined,
  personal: string[] | undefined,
  personalSkills: PersonalSkill[],
  memoryItems: Memory[],
) {
  const memories =
    settings.remember && agent?.memory !== false
      ? selectMemory(memoryItems, settings.memoryEffort, agent?.id || "mark", settings.sharedMemory)
      : [];
  const style = { normal: "自然", direct: "直接精炼", detailed: "详细解释", friendly: "亲切友好" }[
    settings.replyStyle
  ];
  const structure = { auto: "", conclusion: "先讲结论", checklist: "使用清单", guided: "循序渐进" }[
    settings.answerStructure
  ];
  const system = [
    agent ? "你的名字是" + agent.name + "。" + (agent.job || "") : "",
    "用户所在时区 " +
      settings.timezone +
      "，当地日期 " +
      new Intl.DateTimeFormat("sv-SE", { timeZone: settings.timezone }).format(new Date()) +
      "。",
    g.systemPrompt,
    agent?.prompt,
    settings.instructions,
    settings.nickname && "可称呼用户为" + settings.nickname,
    settings.role && "用户职业：" + settings.role,
    settings.profile,
    settings.interests.length && "用户兴趣：" + settings.interests.join("、"),
    settings.replyLanguage !== "自动" && "使用" + settings.replyLanguage + "回复。",
    "回答风格：" +
      style +
      "。" +
      structure +
      "。表情符号：" +
      { none: "不用", moderate: "适量", rich: "丰富" }[settings.emojiStyle] +
      "。偏好（0 到 100）：亲和 " +
      settings.toneWarmth +
      "，简洁 " +
      settings.toneConciseness +
      "，专业 " +
      settings.toneTechnical +
      "。",
    ...personalSkills
      .filter((k) => personal?.includes(k.id))
      .map((k) => "启用技能《" + k.name + "》\n" + k.prompt),
    memories.length &&
      {
        high: "用户希望优先应用下列偏好，除非本次明确提出不同要求。",
        balanced: "在与本次提问相关时，结合以下用户偏好。",
        reference: "以下个人偏好仅作背景参考。",
      }[settings.memoryPriority],
    ...memories.map((m) => "相关偏好：" + m.text),
  ]
    .filter(Boolean)
    .join("\n");
  return { memories, system };
}

export function skillDirectives(skills: ToolId[], g: Generation) {
  return Object.fromEntries(
    skills.map((k) => [k, skillInstruction(k, g.customTools[k], g.toolHints[k])]),
  );
}

export function questionText(prompt: string, excerpts?: Turn["quotes"]) {
  const quotes = excerpts
    ?.map((q) =>
      q.text
        .split("\n")
        .map((l) => "> " + l)
        .join("\n"),
    )
    .join("\n\n");
  return quotes ? "引用内容\n" + quotes + "\n\n" + prompt : prompt;
}

export function conversationHistory(
  turns: Turn[],
  g: Pick<Generation, "history" | "limitTurns">,
  liveFiles: ReadonlySet<string>,
) {
  const previous = g.limitTurns ? turns.slice(-g.history) : turns;
  const history: ChatRequest["history"] = [];
  let previousImage: string | undefined;
  for (const t of previous) {
    const source = t.replies[t.current];
    if (!source) continue;
    const body = replyText(source);
    if (!body) continue;
    const img = source.blocks.find(
      (b) => b.kind === "file" && b.file.kind === "image" && liveFiles.has(b.file.id),
    );
    if (img?.kind === "file") previousImage = img.file.id;
    history.push(
      {
        role: "user",
        text: questionText(t.prompt, t.quotes),
        files: t.files.map((f) => f.id).filter((id) => liveFiles.has(id)),
      },
      { role: "assistant", text: body },
    );
  }
  return { history, previousImage };
}

export function selectedSkills(
  options: ChatOptions,
  mention: Assistant | undefined,
  installed: ToolId[],
) {
  const active = new Set<ToolId>(
    [...options.tools, ...(mention?.tools ?? [])].filter((k) => installed.includes(k)),
  );
  if (installed.includes("web") && (options.web || mention?.web)) active.add("web");
  return active;
}
