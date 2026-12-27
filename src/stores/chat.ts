import { initialTitle, suggestTitle } from "@/lib/thread-title";
import { firstPreview } from "@/lib/visualization/snippets";
import { stopSpeech, narrate } from "@/lib/speech";
import { accessibleModel, useProviders } from "./registry";
import { useSkills } from "./skills";
import { useAssistants } from "./assistants";
import { type DiscardedThread, type ThreadLabel } from "@/data/organization";
import { create } from "zustand";
import { toast } from "sonner";
import { chatPayload, createReply, streamChat } from "@/lib/requestChat";
import { api, errorText, warn } from "@/lib/api";
import { requireAccount, refreshUsage } from "./runtime";
import { flush, discardUnsaved } from "@/lib/sync";
import { useStudio } from "./studio";
import { uid } from "@/lib/id";
import type { ChatEvent } from "../../shared/protocol";
import { getExample, getModel } from "@/data/catalog";

import { useMemories } from "./memories";
import { useGeneration } from "./generation";

import { appendThought, interruptedReply, replyText } from "@/lib/progress";
import type {
  ChatOptions,
  Draft,
  Playback,
  Reply,
  Scenario,
  Thread,
  ToolId,
  Turn,
  WorkspaceFile,
} from "@/lib/types";
import { ui, useView, closeFileTab } from "./ui";
import { useSettings } from "./settings";

const emptyDraft: Draft = { text: "", files: [] };
interface ChatState {
  threads: Thread[];
  labels: ThreadLabel[];
  trash: DiscardedThread[];
  activeId: string;
  newOptions: ChatOptions;
  assistant: string;
  drafts: Record<string, Draft>;
  uploads: WorkspaceFile[];
  run: Playback | null;
  queued: (Draft & { options: ChatOptions }) | null;
}

export function defaults() {
  const settings = useSettings.getState();
  const options: ChatOptions = {
    modelId:
      (settings.startWithAuto && useProviders.getState().facilities.autoModel) ||
      settings.defaultModel,
    autoModel: settings.startWithAuto,
    web: settings.defaultSearch && settings.installed.includes("web"),
    searchMode: settings.defaultSearchMode,
    thinking: settings.newThinking,
    tools: settings.defaultTools.filter((id) => id !== "web" && settings.installed.includes(id)),
  };
  return options;
}

const stateDefaults = (): ChatState => ({
  labels: [],
  trash: [],
  threads: [],
  activeId: "new",
  assistant: "mark",
  newOptions: defaults(),
  drafts: {},
  uploads: [],
  run: null,
  queued: null,
});
export const useChat = create<ChatState>(() => stateDefaults());
const get = useChat.getState,
  set = useChat.setState;
export const activeThread = (state: ChatState) =>
  state.threads.find((s) => s.id === state.activeId);
function draftKey(state: ChatState) {
  return state.activeId === "new" && state.assistant !== "mark"
    ? "assistant-" + state.assistant
    : state.activeId;
}
export const currentDraft = (state: ChatState) => state.drafts[draftKey(state)] ?? emptyDraft;
export const currentOptions = (state: ChatState) =>
  activeThread(state)?.options ?? state.newOptions;
export const activeReply = (turn: Turn) => turn.replies[turn.current];
export const findReply = (state: ChatState, id: string) =>
  activeThread(state)
    ?.turns.flatMap((t) => t.replies)
    .find((r) => r.id === id);

export function updateThread(threadId: string, changes: Partial<Thread>) {
  set((s) => ({ threads: s.threads.map((t) => (t.id === threadId ? { ...t, ...changes } : t)) }));
}
export function updateTurn(turnId: string, changes: Partial<Turn>) {
  const thread = activeThread(get());
  if (thread)
    updateThread(thread.id, {
      turns: thread.turns.map((t) => (t.id === turnId ? { ...t, ...changes } : t)),
    });
}
export function updateReply(turnId: string, changes: Partial<Reply>) {
  const turn = activeThread(get())?.turns.find((t) => t.id === turnId);
  if (turn)
    updateTurn(turn.id, {
      replies: turn.replies.map((reply, i) =>
        i === turn.current ? { ...reply, ...changes } : reply,
      ),
    });
}
export function setOptions(changes: Partial<ChatOptions>) {
  if ((changes.web || changes.tools || changes.personal) && !requireAccount()) return;
  if (changes.web && !useSettings.getState().installed.includes("web")) {
    toast("请先在技能中心安装联网搜索", {
      action: { label: "打开", onClick: () => ui.navigate("tools") },
    });
    return;
  }
  const now = get();
  const options = {
    ...currentOptions(now),
    ...(changes.modelId ? { autoModel: false } : {}),
    ...changes,
  };
  if (now.activeId === "new") set({ newOptions: options });
  else updateThread(now.activeId, { options });
}

export function setDraft(changes: Partial<Draft>) {
  if (changes.text !== undefined && !changes.text.trim())
    changes = { ...changes, fromVoice: undefined };
  set((s) => ({ drafts: { ...s.drafts, [draftKey(s)]: { ...currentDraft(s), ...changes } } }));
}
export function stop() {
  stopSpeech();
  interrupt();
}
export function restoreQueue() {
  const { queued } = get();
  if (queued) {
    set({ queued: null });
    const draft = currentDraft(get());
    const files = [...new Map([...queued.files, ...draft.files].map((f) => [f.id, f])).values()];
    setDraft({
      quotes: [...(queued.quotes ?? []), ...(draft.quotes ?? [])],
      fromVoice: draft.fromVoice || queued.fromVoice,
      example: draft.text ? undefined : queued.example,
      text: [queued.text, draft.text].filter(Boolean).join("\n"),
      files,
    });
    if (files.length > 4) toast("已合并附件，请保留最多 4 个后再发送");
  }
}
export function openThread(id: string, turnId?: string) {
  if (id !== get().activeId) stop();
  const target = get().threads.find((t) => t.id === id);
  if (!target) return;
  const assistant = useAssistants.getState().items.find((a) => target.assistant === a.id);
  set({ activeId: id, assistant: assistant?.id ?? "mark" });
  ui.reset();
  if (turnId) ui.jump(turnId);
}
export function beginTopic(id: string, focus = true) {
  if (id !== "mark" && !requireAccount()) return;
  stop();
  const a = useAssistants.getState().items.find((agent) => agent.id === id);
  const options = defaults();
  if (a) {
    if (a.model) {
      options.modelId = accessibleModel(a.model);
      options.autoModel = false;
    }
    options.tools = (a.tools ?? options.tools).filter((k) =>
      useSettings.getState().installed.includes(k),
    );
    options.tools = options.tools.filter((k) => k !== "web");
    options.personal = useSkills
      .getState()
      .items.filter((s) => a.personal?.includes(s.id))
      .map((s) => s.id);
    options.web = a.web && useSettings.getState().installed.includes("web");
    if (options.web) options.searchMode = "auto";
  }
  const current = get();
  const preserve = !a && current.assistant === "mark" && current.drafts.new?.text;
  set({
    activeId: "new",
    assistant: a?.id ?? "mark",
    newOptions: preserve ? current.newOptions : options,
  });
  ui.reset();
  if (focus) ui.focus();
}
export function newThread() {
  beginTopic(get().assistant);
}
export function goHome() {
  beginTopic("mark", false);
}
export function deleteThread(id: string) {
  if (id === get().activeId) newThread();
  const thread = get().threads.find((t) => t.id === id);
  if (!thread) return;
  set((s) => ({
    trash: [{ thread, removed: Date.now() }, ...s.trash],
    threads: s.threads.filter((t) => t.id !== id),
    drafts: Object.fromEntries(Object.entries(s.drafts).filter(([k]) => k !== id)),
  }));
}
export function restoreThread(id: string) {
  const entry = get().trash.find((t) => t.thread.id === id);
  if (!entry) return;
  const thread = {
    ...entry.thread,
    options: {
      ...entry.thread.options,
      modelId:
        (entry.thread.options.autoModel && useProviders.getState().facilities.autoModel) ||
        accessibleModel(entry.thread.options.modelId),
    },
  };
  set((s) => ({ threads: [thread, ...s.threads], trash: s.trash.filter((t) => t !== entry) }));
  toast.success("已还原对话");
}
// Runs once on entry for accounts that explicitly opted in. The legacy database is never touched.
export function expiredTopics(retention: string) {
  if (!["7", "15", "30"].includes(retention)) return [];
  const cutoff = Date.now() - Number(retention) * 86400000;
  return get()
    .trash.filter((item) => item.removed < cutoff)
    .map((item) => item.thread.id);
}
export function purgeThreads(ids: string[]) {
  if (!ids.length) return;
  set((s) => ({
    trash: s.trash.filter((t) => !ids.includes(t.thread.id)),
    labels: s.labels.map((l) => ({ ...l, threads: l.threads.filter((t) => !ids.includes(t)) })),
  }));
}
export function saveLabel(label: ThreadLabel) {
  set((s) => ({
    labels: s.labels.some((l) => l.id === label.id)
      ? s.labels.map((l) => (l.id === label.id ? label : l))
      : [...s.labels, label],
  }));
}
export function removeLabel(id: string) {
  set((s) => ({ labels: s.labels.filter((l) => l.id !== id) }));
}
export function toggleLabel(label: ThreadLabel, id: string) {
  saveLabel({
    ...label,
    threads: label.threads.includes(id)
      ? label.threads.filter((t) => t !== id)
      : [...label.threads, id],
  });
}
export function removeMessages(ids: string[]) {
  const t = activeThread(get());
  if (!t) return;
  stopSpeech();
  const turns = t.turns.filter((turn) => !ids.includes(turn.id));
  if (turns.length) updateThread(t.id, { turns });
  else deleteThread(t.id);
  ui.select();
  ui.panel(null);
}
export function branch(turnId: string) {
  const t = activeThread(get());
  if (!t) return;
  stop();
  const copy = structuredClone(activeThread(get())!);
  copy.turns = copy.turns.slice(0, copy.turns.findIndex((turn) => turn.id === turnId) + 1);
  copy.id = uid();
  copy.updatedAt = Date.now();
  copy.title = t.title + " · 分支";
  copy.titleSource = "manual";
  copy.pinned = false;
  set({ threads: [copy, ...get().threads] });
  openThread(copy.id);
  toast.success("已从这里新建对话");
}

export function installTool(toolId: ToolId, installed: boolean) {
  if (!requireAccount()) return;
  const list = useSettings.getState().installed;
  useSettings.setState({
    ...(!installed && {
      defaultTools: useSettings.getState().defaultTools.filter((t) => t !== toolId),
      ...(toolId === "web" ? { defaultSearch: false } : {}),
    }),
    installed: installed ? [...new Set([...list, toolId])] : list.filter((id) => id !== toolId),
  });
  if (!installed) {
    const remove = (o: ChatOptions) => ({
      ...o,
      ...(toolId === "web" ? { web: false } : {}),
      tools: o.tools.filter((id) => id !== toolId),
    });
    set((s) => ({
      newOptions: remove(s.newOptions),
      threads: s.threads.map((t) => ({ ...t, options: remove(t.options) })),
    }));
  }
}
export function toggleTool(toolId: ToolId) {
  if (!requireAccount()) return;
  if (toolId === "web") {
    setOptions({ web: !currentOptions(get()).web });
    return;
  }
  const { tools } = currentOptions(get());
  if (!useSettings.getState().installed.includes(toolId)) installTool(toolId, true);
  setOptions({
    tools: tools.includes(toolId) ? tools.filter((id) => id !== toolId) : [...tools, toolId],
  });
}

type Stream = {
  controller: AbortController;
  threadId: string;
  replyId: string;
  turnId: string;
  started: number;
  commit: () => void;
};
let live: Stream | undefined;
function replaceReply(threadId: string, turnId: string, replyId: string, patch: Partial<Reply>) {
  const t = get().threads.find((t) => t.id === threadId);
  if (!t) return;
  updateThread(threadId, {
    turns: t.turns.map((turn) =>
      turn.id !== turnId
        ? turn
        : {
            ...turn,
            replies: turn.replies.map((r) => (r.id === replyId ? { ...r, ...patch } : r)),
          },
    ),
  });
}
function interrupt(message?: string) {
  const current = live;
  if (!current) return;
  current.commit();
  live = undefined;
  current.controller.abort();
  const { threadId, turnId, replyId } = current;
  const r = findReply(get(), replyId);
  if (r)
    replaceReply(
      threadId,
      turnId,
      replyId,
      interruptedReply(
        r,
        message,
        r.duration + Math.round((Date.now() - current.started) / 100) / 10,
      ),
    );
  set({ run: null });
  restoreQueue();
  void flush("thread:" + threadId).catch(() => {});
}
const naming = new Set<string>();
export async function autoName(thread: Thread) {
  const prefs = useSettings.getState();
  const first = thread.turns[0],
    reply = first?.replies[first.current];
  if (
    !prefs.autoTitle ||
    thread.titleSource !== "pending" ||
    !reply ||
    reply.pending ||
    reply.error ||
    reply.stopped ||
    naming.has(reply.id)
  )
    return;
  naming.add(reply.id);
  try {
    const title = await suggestTitle(thread, prefs.auxiliary.title).catch(() => "");
    const current = get().threads.find((t) => t.id === thread.id);
    const live = current?.turns[0];
    if (
      !current ||
      current.titleSource !== "pending" ||
      current.title !== thread.title ||
      live?.id !== first.id ||
      live.replies[live.current]?.id !== reply.id
    )
      return;
    if (title && useSettings.getState().autoTitle)
      updateThread(thread.id, { title, titleSource: "auto" });
    else updateThread(thread.id, { titleSource: "fallback" });
    await flush("thread:" + thread.id).catch(() => {});
  } finally {
    naming.delete(reply.id);
  }
}
async function assist(thread: Thread, turn: Turn, r: Reply) {
  const prefs = useSettings.getState(),
    config = useGeneration.getState();
  const task = (type: "followups", text: string, choice: string) =>
    api<{ text: string }>("assist", "POST", { type, text, choice, source: r.modelId });
  const jobs: Promise<void>[] = [];
  if (turn.replies.length === 1 && thread.id === get().activeId) {
    if (thread.turns.length === 1 && prefs.autoTagThreads) {
      const matches = get().labels.filter(
        (label) =>
          !label.threads.includes(thread.id) &&
          turn.prompt.toLowerCase().includes(label.name.toLowerCase()),
      );
      if (matches.length) {
        matches.forEach((label) => toggleLabel(label, thread.id));
        toast("已添加标签 " + matches.map((l) => "#" + l.name).join(" "), {
          action: {
            label: "撤销",
            onClick: () => {
              for (const label of get().labels)
                if (matches.some((m) => m.id === label.id) && label.threads.includes(thread.id))
                  toggleLabel(label, thread.id);
            },
          },
        });
      }
    }
    const note = turn.prompt
      .match(/^(?:请?记住|以后请|请记得)[，,:：\s]*(.{2,300})$/u)?.[1]
      ?.trim();
    if (
      note &&
      prefs.remember &&
      prefs.autoExtractMemory &&
      !useMemories.getState().items.some((m) => m.text === note)
    ) {
      toast("要把这条偏好用于今后的对话吗？", {
        duration: 12000,
        action: {
          label: "查看并保存",
          onClick: () => {
            ui.show({ type: "memory", text: note, assistant: r.assistant });
          },
        },
      });
    }
  }
  if (turn.id === thread.turns[0]?.id) {
    const saved = get().threads.find((t) => t.id === thread.id);
    if (saved) jobs.push(autoName(saved));
  }
  if (prefs.nextPrompts && replyText(r) && !getModel(r.modelId).image) {
    jobs.push(
      task(
        "followups",
        (turn.prompt + "\n" + replyText(r)).slice(-6000),
        config.tasks.followup || "system",
      ).then((data) => {
        const followups = [
          ...new Set(
            data.text
              .split("\n")
              .map((l) => l.replace(/^[-\d.*\s、]+/, "").trim())
              .filter((l) => l && l.length < 100),
          ),
        ].slice(0, 3);
        replaceReply(thread.id, turn.id, r.id, { followups });
      }),
    );
  }
  await Promise.allSettled(jobs);
  void refreshUsage().catch(() => {});
}
function play(thread: Thread, turn: Turn, reply: Reply, continuing = false, rollback?: () => void) {
  stopSpeech();
  const threadId = thread.id,
    turnId = turn.id,
    replyId = reply.id;
  const controller = new AbortController();
  let accumulated = { ...reply, pending: true, error: undefined, stopped: undefined } as Reply;
  let requestAt = Date.now();
  let scheduled: number | undefined;
  let progress: Playback = {
    threadId,
    turnId,
    replyId,
    stage: "thinking",
    doneSteps: reply.steps.length,
    units: 0,
  };
  const valid = () =>
    live?.controller === controller && get().activeId === threadId && !controller.signal.aborted;
  function commit() {
    window.clearTimeout(scheduled);
    scheduled = undefined;
    if (!valid()) return;
    replaceReply(threadId, turnId, replyId, accumulated);
    set({ run: progress });
  }
  live = { threadId, turnId, replyId, controller, commit, started: Date.now() };
  commit();
  const speed = { slow: 75, normal: 32, fast: 14, instant: 0 }[useSettings.getState().speed];
  const receive = (event: ChatEvent) => {
    if (!valid()) return;
    if (
      (event.type === "content" || event.type === "reasoning") &&
      accumulated.firstTokenMs === undefined
    )
      accumulated.firstTokenMs = Date.now() - requestAt;
    switch (event.type) {
      case "route":
        accumulated = { ...accumulated, modelId: event.decision.model, routing: event.decision };
        break;
      case "reasoning":
        accumulated = appendThought(accumulated, event.text);
        progress = { ...progress, stage: "thinking", units: progress.units + event.text.length };
        break;
      case "content": {
        const last = accumulated.blocks.at(-1);
        const blocks = [...accumulated.blocks];
        if (last?.kind === "markdown")
          blocks[blocks.length - 1] = { ...last, text: last.text + event.text };
        else blocks.push({ kind: "markdown", text: event.text });
        accumulated = { ...accumulated, blocks };
        progress = { ...progress, stage: "writing", units: progress.units + event.text.length };
        break;
      }
      case "step": {
        const steps = [...accumulated.steps];
        const i = steps.findIndex((s) => s.callId === event.step.callId);
        const step = { ...event.step, executing: !event.done };
        if (i === -1) steps.push(step);
        else steps[i] = step;
        accumulated = { ...accumulated, steps };
        progress = {
          ...progress,
          doneSteps: event.done ? steps.length : steps.length - 1,
          stage: event.done ? "thinking" : event.step.consent === "pending" ? "approval" : "tools",
        };
        break;
      }
      case "sources":
        accumulated = { ...accumulated, sources: event.sources };
        break;
      case "block": {
        const { block } = event;
        accumulated = { ...accumulated, blocks: [...accumulated.blocks, block] };
        if (block.kind === "file")
          set((s) => ({
            uploads: [block.file, ...s.uploads.filter((f) => f.id !== block.file.id)],
          }));
        break;
      }
      case "usage":
        accumulated = {
          ...accumulated,
          usage: {
            input: (reply.usage?.input || 0) + event.input,
            output: (reply.usage?.output || 0) + event.output,
          },
        };
        break;
      case "done": {
        accumulated = { ...accumulated, pending: false, duration: event.duration + reply.duration };
        commit();
        live = undefined;
        const { queued } = get();
        set({ run: null, queued: null });
        void flush("thread:" + threadId).catch(() => {});
        void assist(thread, turn, accumulated);
        if (
          !getModel(accumulated.modelId).image &&
          !queued &&
          turn.fromVoice &&
          useSettings.getState().autoSpeak &&
          replyText(accumulated).trim() &&
          !useStudio.getState().route
        )
          narrate(reply.id, replyText(accumulated));
        const view = useView.getState();
        if (
          !queued &&
          !view.modal &&
          !view.panel &&
          view.view === "chats" &&
          view.section === "chat" &&
          !useStudio.getState().route
        ) {
          const result = accumulated.blocks.find((b) => b.kind === "file");
          if (result && useSettings.getState().autoPreview)
            ui.panel({ type: "file", file: result.file });
          else if (accumulated.sources.length && useGeneration.getState().openSources)
            ui.panel({ type: "sources", replyId });
          else if (
            useSettings.getState().liveCanvasSplit &&
            matchMedia("(min-width:1041px)").matches
          ) {
            const preview = firstPreview(accumulated.blocks);
            if (preview) ui.panel(preview);
          }
        }
        if (queued) {
          const draft = currentDraft(get());
          send(queued, queued.options);
          setDraft(draft);
        }
        return;
      }
    }
    if (!speed || (event.type !== "content" && event.type !== "reasoning")) commit();
    else scheduled ??= window.setTimeout(commit, speed);
  };
  void (async () => {
    try {
      await flush("thread:" + threadId);
    } catch {
      if (valid()) {
        if (rollback) {
          live = undefined;
          controller.abort();
          set({ run: null });
          rollback();
          restoreQueue();
          discardUnsaved("thread:" + threadId);
        } else interrupt("保存失败，未发送请求");
      }
      return;
    }
    if (!valid()) return;
    requestAt = Date.now();
    try {
      await streamChat(
        chatPayload(thread, turn, reply, continuing, libraryIds(get())),
        controller.signal,
        receive,
      );
    } catch (err) {
      if (valid()) interrupt(errorText(err));
    }
  })();
}
export function send(draft = currentDraft(get()), options = currentOptions(get())) {
  if (!requireAccount()) return;
  if (draft.files.length > 4) {
    toast.error("每条消息最多添加 4 个文件");
    return;
  }
  const prompt = draft.text.trim() || (draft.files.length ? "请帮我看看这些附件。" : "");
  if (!prompt) return;
  if (get().run) {
    if (get().queued) {
      toast("已有一条消息在等待发送");
      return;
    }
    set({ queued: { ...draft, options } });
    setDraft({ ...emptyDraft, example: undefined, quotes: undefined });
    return;
  }
  const now = Date.now(),
    state = get();
  const thread: Thread = activeThread(state) ?? {
    id: uid(),
    assistant: state.assistant,
    title: initialTitle(prompt, draft.files),
    titleSource: useSettings.getState().autoTitle ? "pending" : "manual",
    updatedAt: now,
    options,
    turns: [],
  };
  let reply: Reply;
  try {
    reply = createReply({ ...draft, text: prompt }, options, state.assistant);
  } catch (e) {
    warn(e);
    return;
  }
  const turn: Turn = {
    id: uid(),
    time: now,
    prompt,
    fromVoice: draft.fromVoice,
    files: draft.files,
    quotes: draft.quotes,
    replies: [reply],
    current: 0,
  };
  const next = { ...thread, updatedAt: now, turns: [...thread.turns, turn] };
  set({
    threads: [next, ...state.threads.filter((t) => t.id !== next.id)],
    activeId: next.id,
    drafts: { ...state.drafts, [draftKey(state)]: emptyDraft },
  });
  ui.find(false);
  ui.select();
  play(
    next,
    turn,
    reply,
    false,
    state.activeId === "new"
      ? () => {
          const pending = currentDraft(get());
          set((s) => ({
            threads: s.threads.filter((t) => t.id !== next.id),
            activeId: "new",
            drafts: {
              ...s.drafts,
              [draftKey(state)]: {
                ...draft,
                text: [draft.text, pending.text].filter(Boolean).join("\n"),
                files: [...draft.files, ...pending.files],
              },
            },
          }));
        }
      : undefined,
  );
}

export function fillExample(id: Scenario) {
  const sample = getExample(id);
  const opts = currentOptions(get());
  if (sample.web && !useSettings.getState().installed.includes("web")) installTool("web", true);
  sample.tools?.forEach((tool) => installTool(tool, true));
  setOptions({
    web: !!sample.web,
    thinking: sample.thinking ?? "auto",
    tools: [...new Set([...opts.tools, ...(sample.tools ?? [])])],
  });
  setDraft({ text: sample.prompt, example: id });
  ui.focus();
}
export function tryExample(id: Scenario, immediate = false) {
  newThread();
  setDraft({ files: [], quotes: undefined });
  fillExample(id);
  if (immediate) send();
}

export function saveRevision(turnId: string, replyId: string, blocks: Reply["blocks"]) {
  const turn = activeThread(get())?.turns.find((t) => t.id === turnId);
  if (!turn || get().run || activeReply(turn).id !== replyId) return false;
  const original = activeReply(turn);
  const revision: Reply = {
    ...original,
    blocks,
    id: uid(),
    time: Date.now(),
    edited: true,
    translation: undefined,
    translator: undefined,
    translationLang: undefined,
    feedback: undefined,
    pending: false,
    error: undefined,
    stopped: undefined,
    followups: undefined,
  };
  stopSpeech();
  updateTurn(turnId, { current: turn.replies.length, replies: [...turn.replies, revision] });
  ui.panel(null);
  return true;
}
export function regenerate(turnId: string, modelId?: string, edit?: string) {
  if (get().run) return;
  const thread = activeThread(get());
  const turn = thread?.turns.find((t) => t.id === turnId);
  if (!turn || !thread) return;
  stopSpeech();
  const prompt = edit ?? turn.prompt;
  let reply: Reply;
  try {
    reply = createReply(
      { text: prompt, files: turn.files, quotes: turn.quotes },
      thread.options,
      get().assistant,
      modelId,
    );
  } catch (e) {
    warn(e);
    return;
  }
  const next = {
    ...turn,
    prompt,
    replies: edit ? [reply] : [...turn.replies, reply],
    current: edit ? 0 : turn.replies.length,
  };
  updateThread(thread.id, {
    updatedAt: Date.now(),
    turns: thread.turns.map((t) => (t.id === turnId ? next : t)),
  });
  ui.panel(null);
  play(activeThread(get())!, next, reply);
}
export function resume(turn: Turn) {
  const r = activeReply(turn);
  if (!r.stopped || get().run) return;
  const thread = activeThread(get());
  if (!thread) return;
  stopSpeech();
  play(thread, turn, r, true);
}
export async function resolveApproval(replyId: string, allow: boolean) {
  const run = get().run;
  if (!run || run.replyId !== replyId || run.stage !== "approval") return;
  const id = findReply(get(), replyId)?.steps[run.doneSteps]?.callId;
  if (!id) return;
  try {
    await api("chat/approve", "POST", { id, allow });
  } catch (e) {
    warn(e);
  }
}
export function libraryFiles(state: ChatState) {
  return state.uploads;
}
const fileIndexes = new WeakMap<WorkspaceFile[], ReadonlySet<string>>();
export function libraryIds({ uploads }: Pick<ChatState, "uploads">) {
  let ids = fileIndexes.get(uploads);
  if (!ids) {
    ids = new Set(uploads.map((f) => f.id));
    fileIndexes.set(uploads, ids);
  }
  return ids;
}
export function addAttachment(file: WorkspaceFile) {
  const draft = currentDraft(get());
  if (draft.files.some((f) => f.id === file.id)) return;
  if (draft.files.length >= 4) {
    toast.error("每条消息最多添加 4 个文件");
    return;
  }
  setDraft({ files: [...draft.files, file] });
}
export async function removeUpload(id: string) {
  try {
    await api("files/" + encodeURIComponent(id), "DELETE");
  } catch (e) {
    warn(e);
    return false;
  }

  set((s) => ({
    uploads: s.uploads.filter((f) => f.id !== id),
    drafts: Object.fromEntries(
      Object.entries(s.drafts).map(([k, d]) => [
        k,
        { ...d, files: d.files.filter((f) => f.id !== id) },
      ]),
    ),
  }));
  closeFileTab(id);
  return true;
}

const translations = new Map<string, AbortController>();
export async function translate(turn: Turn, target: string, label: string) {
  const reply = activeReply(turn),
    threadId = get().activeId;
  const id = "translation-" + reply.id;
  translations.get(id)?.abort();
  const controller = new AbortController();
  translations.set(id, controller);
  toast.loading("正在翻译为" + label + "…", { id, duration: Infinity });
  try {
    const result = await api<{ translation: string; model: string }>(
      "translate",
      "POST",
      {
        text: replyText(reply),
        target,
        choice: useSettings.getState().auxiliary.translate,
        source: reply.modelId,
        selected: currentOptions(get()).modelId,
      },
      controller.signal,
    );
    if (controller.signal.aborted) return;
    replaceReply(threadId, turn.id, reply.id, {
      translation: result.translation,
      translationLang: label,
      translator: getModel(result.model).name,
    });
    toast.success("已翻译为" + label, { id, duration: 2400 });
    void refreshUsage().catch(() => {});
  } catch (e) {
    if (!controller.signal.aborted) toast.error(errorText(e), { id, duration: 5000 });
  } finally {
    if (translations.get(id) === controller) translations.delete(id);
  }
}
