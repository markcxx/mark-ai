import { interruptedReply } from "@/lib/progress";
import { api, bindWorkspaceAccount, type Bootstrap } from "@/lib/api";
import { schedule, flush, flushAll, initRevisions } from "@/lib/sync";
import type { Thread } from "@/lib/types";
import { readAgentUrl } from "@/hooks/useAgentWorkspace";
import { useChat, autoName, defaults, stop, expiredTopics, purgeThreads } from "./chat";
import { useSkills } from "./skills";
import { useSettings } from "./settings";
import { useGeneration } from "./generation";
import { builtInAssistants, useAssistants } from "./assistants";
import { useMemories } from "./memories";
import { hydrateCatalog, useProviders } from "./providers";
import { useInbox, loadPosts, type Notice } from "./inbox";
import { useRuntime } from "./runtime";

import { useStudio } from "./studio";
import { availableModels } from "./registry";

import {
  draftName,
  guestPreferences,
  guestOptions,
  setGuestPreferences,
  setGuestOptions,
} from "./guest";
export function restore(data: Bootstrap) {
  const { directory, actor, local, registration, docs, catalog, files, usage, posts } = data;
  bindWorkspaceAccount(actor?.id);
  const admin = actor?.role === "owner" || actor?.role === "admin";
  useRuntime.setState({
    actor,
    admin,
    local,
    registration,
    usage,
    directory,
    fileLimits: data.fileLimits,
  });
  const records = new Map(docs.map((doc) => [doc.id, doc.data]));
  const saved = <T>(key: string) => (records.get(key) as Partial<T>) || {};
  initRevisions(docs);

  const prefs = saved<ReturnType<typeof useSettings.getState>>("preferences");
  if (!prefs.trashCleanupConfirmed) prefs.trashRetention = "never";
  const guestSettings = actor ? {} : guestPreferences();
  useSettings.setState({
    avatar: actor?.avatar ? "account" : "initials",
    ...prefs,
    ...guestSettings,
    userName:
      (!directory || local) && prefs.userName && actor ? prefs.userName : actor?.name || "访客",
    userHandle:
      directory && actor && !local
        ? actor.username || ""
        : prefs.userHandle || actor?.id?.slice(0, 10) || "",
  });
  useGeneration.setState(saved("generation"));
  const { hidden = [], excluded = [] } = saved<{ hidden: string[]; excluded: string[] }>("catalog");
  useProviders.setState({ hidden, excluded });
  hydrateCatalog(catalog);
  const models = availableModels(useProviders.getState());
  const newOptions = actor ? defaults() : guestOptions(defaults(), models);
  useAssistants.setState({ items: builtInAssistants(), ...saved("assistants") });
  useMemories.setState(saved("memory"));
  useSkills.setState(saved("skills"));
  loadPosts(posts, saved<{ items: Notice[] }>("inbox").items);
  const threads: Thread[] = [],
    trash: { thread: Thread; removed: number }[] = [];
  for (const doc of docs) {
    if (!doc.id.startsWith("thread:")) continue;
    const { removed, ...rest } = doc.data;
    const thread = rest as unknown as Thread;
    if (thread.options?.autoModel && catalog.facilities.autoModel)
      thread.options.modelId = catalog.facilities.autoModel;
    else if (thread.options && !models.some((m) => m.id === thread.options.modelId))
      thread.options.modelId = useSettings.getState().defaultModel;
    for (const turn of thread.turns)
      for (const r of turn.replies)
        if (r.pending) Object.assign(r, interruptedReply(r, "上次生成中断，已保留收到的内容"));
    if (typeof removed === "number") trash.push({ thread, removed });
    else threads.push(thread);
  }
  const guestDraft = localStorage.getItem(draftName);
  const drafts = saved<Pick<ReturnType<typeof useChat.getState>, "drafts">>("drafts").drafts || {};
  const available = new Map(files.map((f) => [f.id, f]));
  for (const draft of Object.values(drafts)) {
    draft.files = draft.files.flatMap((f) => available.get(f.id) ?? []);
  }
  if (guestDraft)
    drafts.new = {
      ...drafts.new,
      files: drafts.new?.files ?? [],
      text: [drafts.new?.text, guestDraft].filter(Boolean).join("\n"),
    };
  useChat.setState({
    ...saved("labels"),
    threads: threads.sort((a, b) => b.updatedAt - a.updatedAt),
    trash,
    uploads: files,
    newOptions,
    drafts,
  });
  const protectedPath = /^\/(settings|admin|c|agent|files)(\/|$)/.test(location.pathname);
  const entering = ["/login", "/register", "/reset", "/forgot", "/waitlist"].includes(
    location.pathname,
  );
  if ((!actor && protectedPath) || (entering && (!actor || (directory && local))))
    useRuntime.setState({
      auth:
        location.pathname === "/register" &&
        (registration ||
          new URLSearchParams(location.search).has("invite") ||
          new URLSearchParams(location.search).has("invitation"))
          ? "register"
          : "login",
    });
  if (
    actor &&
    ((!admin && useStudio.getState().route?.scope === "admin") ||
      (entering && !(directory && local)))
  )
    history.replaceState(null, "", "/");
  if (!actor || (!admin && useStudio.getState().route?.scope === "admin"))
    useStudio.setState({ route: null });
  if (actor || !protectedPath) readAgentUrl();
  if (actor && guestDraft && !useSettings.getState().autoSaveDraft)
    localStorage.removeItem(draftName);
  else if (actor && guestDraft) {
    schedule("drafts", { drafts });
    void flush("drafts")
      .then(() => localStorage.removeItem(draftName))
      .catch(() => {});
  }
}
function watch() {
  const disposers: (() => void)[] = [];
  function leave() {
    stop();
    void flushAll(true).catch(() => {});
  }
  const login = () => useRuntime.setState({ auth: "login" });
  const visible = () => {
    if (document.visibilityState === "hidden") void flushAll(true).catch(() => {});
  };
  window.addEventListener("markai:login", login);
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", visible);
  disposers.push(() => {
    window.removeEventListener("markai:login", login);
    window.removeEventListener("pagehide", leave);
    document.removeEventListener("visibilitychange", visible);
  });
  if (!useRuntime.getState().actor) {
    disposers.push(
      useSettings.subscribe(setGuestPreferences),
      useChat.subscribe((s, previous) => {
        if (s.newOptions !== previous.newOptions) setGuestOptions(s.newOptions);
        if (s.drafts === previous.drafts) return;
        if (s.drafts.new?.text) localStorage.setItem(draftName, s.drafts.new.text);
        else localStorage.removeItem(draftName);
      }),
    );
  } else {
    disposers.push(
      useSettings.subscribe((s, previous) => {
        schedule("preferences", s);
        if (previous.autoSaveDraft !== s.autoSaveDraft)
          schedule("drafts", s.autoSaveDraft ? { drafts: useChat.getState().drafts } : null);
        if (
          s.startWithAuto !== previous.startWithAuto ||
          s.defaultModel !== previous.defaultModel ||
          s.defaultSearch !== previous.defaultSearch ||
          s.defaultSearchMode !== previous.defaultSearchMode ||
          s.defaultTools !== previous.defaultTools ||
          s.newThinking !== previous.newThinking
        ) {
          const chat = useChat.getState();
          if (chat.activeId === "new" && chat.assistant === "mark") {
            const opts = { ...chat.newOptions };
            if (
              s.startWithAuto !== previous.startWithAuto ||
              (s.defaultModel !== previous.defaultModel && !s.startWithAuto)
            ) {
              const { autoModel, modelId } = defaults();
              Object.assign(opts, { autoModel, modelId });
            }
            if (s.defaultSearch !== previous.defaultSearch) opts.web = defaults().web;
            if (s.defaultSearchMode !== previous.defaultSearchMode)
              opts.searchMode = s.defaultSearchMode;
            if (s.newThinking !== previous.newThinking) opts.thinking = s.newThinking;
            if (s.defaultTools !== previous.defaultTools) opts.tools = defaults().tools;
            useChat.setState({ newOptions: opts });
          }
        }
      }),
      useGeneration.subscribe((s) => schedule("generation", s)),
      useAssistants.subscribe((s) => schedule("assistants", s)),
      useSkills.subscribe((s) => schedule("skills", s)),
      useMemories.subscribe((s) => schedule("memory", s)),
      useInbox.subscribe((s) => schedule("inbox", { items: s.items.slice(0, 500) })),
      useProviders.subscribe(({ hidden, excluded }, p) => {
        if (hidden !== p.hidden || excluded !== p.excluded)
          schedule("catalog", { hidden, excluded });
      }),
      useChat.subscribe((s, p) => {
        if (s.drafts !== p.drafts && useSettings.getState().autoSaveDraft)
          schedule("drafts", { drafts: s.drafts }, 420);
        if (s.labels !== p.labels) schedule("labels", { labels: s.labels });
        if (
          s.threads !== p.threads ||
          s.trash !== p.trash ||
          (s.run !== p.run && p.run && !s.run)
        ) {
          const prev = new Map(p.threads.map((t) => [t.id, t]));
          const removed = new Map(p.trash.map((v) => [v.thread.id, v]));
          const ids = new Set<string>();
          for (const thread of s.threads) {
            ids.add(thread.id);
            if (prev.get(thread.id) !== thread || (p.run?.threadId === thread.id && !s.run))
              schedule("thread:" + thread.id, thread, s.run?.threadId === thread.id ? 1300 : 25);
          }
          for (const entry of s.trash) {
            ids.add(entry.thread.id);
            if (removed.get(entry.thread.id) !== entry)
              schedule("thread:" + entry.thread.id, { ...entry.thread, removed: entry.removed });
          }
          for (const id of [...prev.keys(), ...removed.keys()])
            if (!ids.has(id)) schedule("thread:" + id, null);
        }
      }),
    );
  }
  return () => disposers.forEach((fn) => fn());
}
export async function bootstrap() {
  const data = await api<Bootstrap>("bootstrap");
  restore(data);
  const dispose = watch();
  if (data.actor) {
    purgeThreads(expiredTopics(useSettings.getState().trashRetention));
    // A reload can interrupt the request between the first saved reply and its title.
    for (const thread of useChat.getState().threads)
      if (thread.titleSource === "pending" && Date.now() - thread.updatedAt < 5 * 60_000)
        void autoName(thread);
  }
  return dispose;
}
