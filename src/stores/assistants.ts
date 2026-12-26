import { availableModels, useProviders } from "./registry";
import { create } from "zustand";
import type { Scenario, ToolId } from "@/lib/types";

export type Approval = "inherit" | "ask" | "auto";
export type Assistant = {
  id: string;
  name: string;
  icon: string;
  model?: string;
  web: boolean;
  tools?: ToolId[];
  personal?: string[];
  description: string;
  example: Scenario;
  job?: string;
  prompt?: string;
  opening?: string;
  questions?: string[];
  approval?: Approval;
  temperature?: number;
  background?: string;
  memory?: boolean;
  status?: string;
};
const defaults: Assistant[] = [
  {
    id: "gpt",
    name: "吉皮缇",
    icon: "jade",
    web: true,
    tools: ["calculator", "writing", "chart"],
    job: "通用助理",
    description: "整理资料、分析数据和撰写文稿",
    example: "analytics",
    opening: "把零散的思路发给我吧。我们可以一起整理成计划，也可以先解决眼下最重要的一件事。",
    prompt: "先弄清楚目标，再组织回答。涉及数据时写出依据，用简短的小标题说明结论。",
  },
  {
    id: "claude",
    name: "克洛蒂",
    icon: "amber",
    web: false,
    tools: ["writing", "canvas", "diagram"],
    job: "创作与编程",
    description: "撰写长文、推敲方案，制作可交互的原型",
    example: "writing",
    opening: "你可以从一个想法说起，我来帮你推敲细节，最后由你拍板。",
    prompt:
      "用清晰自然的中文协助写作和开发。先给出具体版本，再简短说明关键取舍。处理已有文稿时保留作者的语气。",
  },
  {
    id: "gemini",
    name: "哈基米",
    icon: "lilac",
    web: true,
    tools: ["writing", "diagram", "chart"],
    job: "多模态研究",
    description: "核对网页、看图并提炼长资料",
    example: "research",
    opening: "把图片、文件或想查的问题交给我。我会把有用的线索串起来，标清出处。",
    prompt: "综合文字、图像和网页材料，区分已知事实和推断。优先引用能核对的一手来源。",
  },
  {
    id: "deepseek",
    name: "大肥鱼",
    icon: "ocean",
    web: true,
    tools: ["calculator", "chart", "diagram"],
    job: "推理与数据",
    description: "梳理复杂问题、核算表格与指标",
    example: "analytics",
    opening: "有哪个问题让你卡住了？给我一组数字，或者一个还没想清楚的判断，我们一起验证。",
    prompt: "从假设出发拆解复杂问题，给出可复核的数字、必要的推导和结论。",
  },
];
export const portraitIds = ["jade", "amber", "lilac", "ocean"] as const;
export const useAssistants = create<{ items: Assistant[] }>(() => ({ items: defaults }));
export function assistantNameError(name: string, id: string, items: Assistant[]) {
  const value = name.trim();
  if (!value) return "";
  if (value.startsWith("@")) return "名称开头无需输入 @";
  if (items.some((a) => a.id !== id && a.name.trim().toLowerCase() === value.toLowerCase()))
    return "已有同名助理，请换个名字";
  return "";
}
export function saveAssistant(assistant: Assistant) {
  useAssistants.setState((s) => ({
    items: s.items.some((a) => a.id === assistant.id)
      ? s.items.map((a) => (a.id === assistant.id ? assistant : a))
      : [...s.items, assistant],
  }));
}
export function updateAssistant(id: string, patch: Partial<Assistant>) {
  useAssistants.setState((s) => ({
    items: s.items.map((a) => (a.id === id ? { ...a, ...patch } : a)),
  }));
}
const family: Record<string, RegExp> = {
  gpt: /gpt-(5|6)/i,
  gemini: /gemini-/i,
  claude: /claude-.*sonnet/i,
  deepseek: /deepseek-(?:chat|v4)/i,
};
export function builtInAssistants() {
  const models = availableModels(useProviders.getState());
  return defaults.map((a) => ({
    ...a,
    model: models.find((m) => !m.image && family[a.id].test(m.id))?.id,
  }));
}
export const defaultAssistant = (id: string) => builtInAssistants().find((a) => a.id === id);

/** A mention is scoped to one reply. Longest names win when a name contains spaces. */
export function mentionedAssistant(input: string, agents: Assistant[]) {
  const ordered = agents
    .filter((a) => a.name.trim())
    .toSorted((a, b) => b.name.length - a.name.length);
  for (const match of input.matchAll(/(?:^|\s|[，。！；：、（【])@/gu)) {
    const rest = input.slice(match.index + match[0].length);
    const agent = ordered.find(
      (a) => rest.startsWith(a.name) && /^($|[\s,，:：。!?！？])/u.test(rest.slice(a.name.length)),
    );
    if (agent) return agent;
  }
}
