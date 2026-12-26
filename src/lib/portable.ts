import { z } from "zod";
import type { Preferences } from "./types";

// Intentionally exclude identity, provider details, prompts and destructive retention policies.
const percent = z.number().min(0).max(100);
const font = z
  .string()
  .max(180)
  .regex(/^[\p{L}\p{N} ._-]+$/u);
const nav = z.enum(["new", "search", "files", "tools", "models"]);
const keys = z.string().min(1).max(20);
const layout = z
  .object({
    theme: z.enum(["light", "dark", "system"]),
    uiLocale: z.enum(["zh-CN", "zh-TW", "en", "auto"]),
    accent: z.enum([
      "custom",
      "red",
      "gold",
      "lemon",
      "lime",
      "pink",
      "black",
      "blue",
      "teal",
      "violet",
      "orange",
      "indigo",
      "rose",
      "green",
      "sky",
    ]),
    customColor: z.string().regex(/^#[0-9a-f]{6}$/i),
    neutral: z.enum(["stone", "warm", "cool", "gray", "sand", "zinc", "sage"]),
    density: z.enum(["compact", "comfortable", "spacious"]),
    guidePlacement: z.enum(["left", "right", "off"]),
    cornerRadius: z.enum(["sharp", "default", "round"]),
    canvasTexture: z.enum(["plain", "dots", "glow"]),
    motion: z.enum(["agile", "smooth"]),
    reducedMotion: z.boolean(),
    antialias: z.boolean(),
    fontFamily: font,
    monoFont: font,
    fontFallback: z.array(font).max(30),
    monoFallback: z.array(font).max(30),
    fontSize: z.number().min(10).max(30),
    codeSize: z.number().min(8).max(26),
    codeTheme: z.string().max(140),
    diagramTheme: z.string().max(140),
    chartPalette: z.string().max(140),
    codeLines: z.boolean(),
    codeWrap: z.boolean(),
    codeCopy: z.enum(["toolbar", "always"]),
    codeAutoFold: z.number().int().min(0).max(5000),
    showModelIcon: z.boolean(),
    showLinkIcon: z.boolean(),
    timeStamps: z.boolean(),
    showToolDuration: z.boolean(),
    showStats: z.boolean(),
    renderMath: z.boolean(),
    inlineMath: z.boolean(),
    navOrder: z
      .array(nav)
      .length(5)
      .refine((v) => new Set(v).size === v.length),
    navHidden: z.array(nav).max(5),
    recentCount: z.number().int().min(0).max(100),
    showRecent: z.boolean(),
    assistantList: z.boolean(),
    showSuggestions: z.boolean(),
    suggestModels: z.boolean(),
    historyMarks: z.enum(["emoji", "model", "none"]),
    messageStyle: z.enum(["bubble", "document", "card"]),
    contentWidth: z.enum(["compact", "standard", "wide"]),
    actionVisibility: z.enum(["always", "hover"]),
    selectionBar: z.boolean(),
    inlineAsk: z.boolean(),
    transition: z.enum(["none", "fade", "smooth"]),
    autoScroll: z.boolean(),
    questionIndex: z.boolean(),
    trace: z.enum(["auto", "open", "closed"]),
    speed: z.enum(["slow", "normal", "fast", "instant"]),
    thinkingDisplay: z.enum(["expand", "collapse", "always"]),
    defaultFileZoom: z.number().min(20).max(400),
    lightDocs: z.boolean(),
    autoPreview: z.boolean(),
    speechRate: z.number().min(0.1).max(4),
    speechVolume: z.number().min(0).max(1),
    speechPitch: z.number().min(0).max(2),
    ttsEngine: z.enum(["browser", "cloud"]),
    speechSkipCode: z.boolean(),
    speechVoice: z.string().max(260),
    cloudVoice: z.string().max(260),
    voiceEntry: z.boolean(),
    sttLocale: z.string().max(60),
    vadAutoStop: z.boolean(),
    autoSpeak: z.boolean(),
    enableShortcuts: z.boolean(),
    newChatShortcut: keys,
    toggleSidebarShortcut: keys,
    focusInputShortcut: keys,
    searchShortcut: z.enum(["k", "shift-k"]),
    enterMode: z.enum(["enter", "modifier"]),
    followupMode: z.enum(["queue", "interrupt"]),
    pasteAsFile: z.boolean(),
    pasteSize: z.number().min(100).max(100000),
    noticeVolume: percent,
  })
  .partial()
  .refine((s) => Object.keys(s).length > 0);
export function exportPreferences(settings: Preferences) {
  return JSON.stringify(
    { format: "markai.preferences", version: 1, values: layout.parse(settings) },
    null,
    2,
  );
}
export function importPreferences(json: string): Partial<Preferences> {
  const parsed = JSON.parse(json);
  return layout.parse(
    parsed?.format === "markai.preferences" && parsed.version === 1 ? parsed.values : parsed,
  );
}
