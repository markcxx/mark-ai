import {
  selectedSkills,
  conversationGuidance,
  skillDirectives,
  conversationHistory,
  questionText,
} from "./conversationContext";
import { estimateTokens } from "../../shared/context";
import { planAutoModels, lastModel } from "./autoRoute";
import { useSkills } from "@/stores/skills";
import { useGeneration } from "@/stores/generation";
import { useSettings } from "@/stores/settings";
import { useAssistants, mentionedAssistant } from "@/stores/assistants";
import { useMemories } from "@/stores/memories";
import { availableModels, useProviders } from "@/stores/registry";
import type { ChatOptions, Reply, Turn, Thread, Draft } from "./types";
import type { ChatRequest } from "../../server/ai/validation";
import type { ChatEvent } from "../../shared/protocol";
import { ApiError, request } from "./api";
import { replyText } from "./progress";
import { parseSites } from "./sites";

export function createReply(
  draft: Draft,
  options: ChatOptions,
  assistantId: string,
  forceModel?: string,
): Reply {
  const agents = useAssistants.getState().items;
  const mention = mentionedAssistant(draft.text, agents);
  const agent = mention ?? agents.find((a) => a.id === assistantId);
  const settings = useSettings.getState(),
    gen = useGeneration.getState();
  const models = availableModels(useProviders.getState());
  const active = selectedSkills(options, mention, settings.installed);

  const requested = forceModel ?? mention?.model ?? options.modelId;
  let target = models.find((m) => m.id === requested) ?? models.find((m) => !m.image);
  if (!forceModel && active.has("draw") && !target?.image) {
    target = models.find((m) => m.id === gen.tasks.draw && m.image) ?? models.find((m) => m.image);
    if (!target) throw new ApiError("请先在后台启用一个图片模型", 400);
  }
  if (!target) throw new ApiError("暂无可用模型，请先在管理后台配置并发布模型", 400);
  if (target.image) {
    active.clear();
    active.add("draw");
  }
  return {
    id: crypto.randomUUID(),
    autoModel: !!(options.autoModel && !forceModel && !mention?.model && !target.image),
    assistant: agent?.id,
    modelId: target.id,
    time: Date.now(),
    steps: [],
    duration: 0,
    blocks: [],
    sources: [],
    pending: true,
    skills: [...active],
    personal: target.image
      ? []
      : [...new Set([...(options.personal ?? []), ...(mention?.personal ?? [])])],
    thinking: options.thinking,
    searchMode: options.web ? (options.searchMode ?? "auto") : "auto",
  };
}
export function chatPayload(
  thread: Thread,
  turn: Turn,
  r: Reply,
  resume: boolean,
  liveFiles: ReadonlySet<string>,
): ChatRequest {
  if (turn.files.some((f) => !liveFiles.has(f.id)))
    throw new ApiError("原附件已移除，请重新上传后提问", 410);
  const settings = useSettings.getState(),
    g = useGeneration.getState();
  const agent = useAssistants.getState().items.find((a) => a.id === r.assistant);
  const skills = r.skills ?? [];
  const { system } = conversationGuidance(
    settings,
    g,
    agent,
    r.personal ?? thread.options.personal,
    useSkills.getState().items,
    useMemories.getState().items,
  );
  const confirm = skills
    .filter((id) => ["calculator", "chart", "canvas", "web", "draw"].includes(id))
    .filter(
      (id) =>
        g.toolBehavior[id] === "ask" ||
        (!["ask", "auto"].includes(g.toolBehavior[id]) && agent?.approval === "ask"),
    );
  const turns = thread.turns.slice(
    0,
    thread.turns.findIndex((t) => t.id === turn.id),
  );
  const { history, previousImage } = conversationHistory(turns, g, liveFiles);
  const models = availableModels(useProviders.getState());
  const plan =
    r.autoModel && !resume
      ? planAutoModels(
          models.find((m) => m.id === r.modelId),
          models,
          { text: turn.prompt, files: turn.files, quotes: turn.quotes },
          thread.options,
          settings.auxiliary.vision,
          g,
          {
            historyTokens: history.reduce((n, m) => n + estimateTokens(m.text), 0),
            previous: lastModel(turns),
            active: new Set(skills),
          },
        )
      : undefined;
  if (plan && !plan.fallback)
    throw new ApiError("没有可用于自动选择的对话模型，请手动选择模型", 400);
  const model = plan?.fallback?.id ?? r.modelId;
  const stops = g.stopSequences
    .split(/\n|[,，]/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 8);
  const prompt = agent ? turn.prompt.replace("@" + agent.name, "").trim() : turn.prompt;
  return {
    model,
    candidates: plan?.choices,
    intentRouting: !resume && g.intentRouting,
    summaryFollows: settings.auxiliary.summary === "follow",
    system,
    history,
    prompt: questionText(prompt, turn.quotes),
    files: turn.files.map((f) => f.id),
    previousImage,
    continuation: resume ? replyText(r) : undefined,
    tools: skills,
    confirm,
    skillOptions: skillDirectives(skills, g),
    sampling: {
      stream: g.stream,
      thinking: r.thinking ?? thread.options.thinking,
      temperature: agent?.temperature ?? g.temperature,
      topP: g.topP,
      maxOutput: g.maxOutput,
      frequencyPenalty: g.frequencyPenalty,
      presencePenalty: g.presencePenalty,
      stops: stops.length ? stops : undefined,
      seed: g.seed.trim() ? Number(g.seed) : undefined,
      effort: g.reasoningEffort,
      json: g.responseFormat === "json",
    },
    search: searchOptions(),
    searchMode: r.searchMode ?? thread.options.searchMode,
    searchQuery: skills.includes("web") ? prompt.slice(0, 450) : undefined,
    toolTimeout: Number(g.toolTimeout),
    compress: g.autoCompress,
    compressAt: g.compressAt,
    summaryModel:
      settings.auxiliary.summary === "follow"
        ? model
        : settings.auxiliary.summary === "system"
          ? ""
          : settings.auxiliary.summary,
  };
}
export async function streamChat(
  payload: ChatRequest,
  signal: AbortSignal,
  notify: (event: ChatEvent) => void,
) {
  const response = await request("chat", "POST", payload, signal);
  if (!response.body || !response.headers.get("content-type")?.includes("ndjson"))
    throw new ApiError("服务器未提供对话流，请重新连接", 502);
  let tail = "",
    done = false;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const packet = await reader.read();
      if (packet.done) break;
      signal.throwIfAborted();
      const lines = (tail + packet.value).split("\n");
      tail = lines.pop() || "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as ChatEvent;
        if (event.type === "error") throw new ApiError(event.message, 502);
        notify(event);
        if (event.type === "done") done = true;
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!done) throw new ApiError("连接意外中断，已保留收到的内容", 502);
}

export function searchOptions() {
  const g = useGeneration.getState();
  return {
    count: g.searchResultCount,
    images: g.searchImages,
    read: g.autoFetchWeb,
    period: g.searchPeriod,
    locale: g.searchLocale,
    region: g.searchRegion,
    depth: g.searchMethod,
    include: parseSites(g.preferredSites).hosts,
    exclude: parseSites(g.blockedSites).hosts,
    cache: Number(g.searchCacheTtl),
  };
}
