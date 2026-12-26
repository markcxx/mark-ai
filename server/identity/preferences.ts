import { eq } from "drizzle-orm";
import { z } from "zod";
import type { AccountsDatabase } from "./directory";
import { userSettings } from "./schema";
import type { Preferences } from "../../src/lib/types";
import { isSpeechVoice } from "../../shared/speech-voices";

const preferences = z.record(z.string(), z.unknown()).catch({});
const codeThemes: Record<string, string> = {
  one: "one-dark-pro",
  github: "standard",
  vscode: "dark-plus",
  material: "material-theme",
  gruvbox: "gruvbox-dark-medium",
  duotone: "min-dark",
};
function copy<T>(schema: z.ZodType<T>, source: unknown, accept: (value: T) => void) {
  const result = schema.safeParse(source);
  if (result.success) accept(result.data);
}

// Only read the current user's compatible preferences. Never replace the original settings row.
export async function previousPreferences(pg: AccountsDatabase, userId: string) {
  const [row] = await pg
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);
  if (!row) return {};
  const p: Partial<Preferences> = {};
  const g = preferences.parse(row.general);
  const speech = preferences.parse(row.speech);
  const l = preferences.parse(row.languageModel);
  copy(z.enum(["light", "dark", "system"]), g.themeMode, (v) => (p.theme = v));
  copy(z.enum(["compact", "comfortable", "spacious"]), g.density, (v) => (p.density = v));
  copy(z.number().int().min(12).max(20), g.chatFontSize, (v) => (p.fontSize = v));
  copy(z.number().min(212).max(340), g.sidebarWidth, (v) => (p.sidebarWidth = v));
  copy(z.boolean(), g.autoScroll, (v) => (p.autoScroll = v));
  copy(z.boolean(), g.defaultWebSearch, (v) => (p.defaultSearch = v));
  copy(z.boolean(), g.showMessageStats, (v) => (p.showStats = v));
  copy(z.boolean(), g.reduceMotion, (v) => (p.reducedMotion = v));
  copy(z.boolean(), g.wideChatMode, (v) => (p.wide = v));
  copy(z.boolean(), g.codeLineNumbers, (v) => (p.codeLines = v));
  copy(z.boolean(), g.codeWrap, (v) => (p.codeWrap = v));
  copy(z.number().int().min(0).max(500), g.codeCollapseLines, (v) => (p.codeAutoFold = v));
  copy(
    z.string().regex(/^[a-z0-9-]{1,100}$/),
    g.codeTheme,
    (v) => (p.codeTheme = Object.hasOwn(codeThemes, v) ? codeThemes[v] : v),
  );
  copy(
    z.string().regex(/^[a-z0-9-]{1,100}$/),
    g.mermaidTheme,
    (v) => (p.diagramTheme = v === "auto" ? "normal" : v),
  );
  copy(
    z.enum(["auto", "expanded", "collapsed"]),
    g.thinkingDisplay,
    (v) => (p.trace = v === "auto" ? "auto" : v === "expanded" ? "open" : "closed"),
  );
  copy(
    z.enum(["auto", "enabled", "disabled"]),
    g.thinkingMode,
    (v) => (p.newThinking = v === "auto" ? "auto" : v === "enabled" ? "deep" : "quick"),
  );
  copy(z.enum(["none", "fade", "smooth"]), g.responseAnimation, (v) => (p.transition = v));
  copy(
    z.enum(["enter", "mod-enter"]),
    g.sendShortcut,
    (v) => (p.enterMode = v === "enter" ? "enter" : "modifier"),
  );
  copy(
    z.enum(["black", "blue", "cyan", "green", "indigo", "magenta", "orange", "red", "violet"]),
    g.primaryColor,
    (v) => (p.accent = v === "cyan" ? "sky" : v === "magenta" ? "pink" : v),
  );
  if (g.commandCenterShortcut === "mod-shift-k") p.searchShortcut = "shift-k";
  if (row.defaultProvider && row.defaultModel)
    p.defaultModel = row.defaultProvider + "/" + row.defaultModel;
  copy(z.string().max(320), g.translationModelKey, (v) => {
    if (v !== "__system__")
      p.auxiliary = {
        translate: v ? v.replace(":", "/") : "follow",
        title: "system",
        summary: "system",
        vision: "system",
      };
  });
  if (isSpeechVoice(speech.voice)) p.cloudVoice = speech.voice;
  if (l.personalizationEnabled === true) {
    copy(z.string().max(6000), l.customInstructions, (v) => (p.instructions = v));
    copy(z.string().max(128), l.preferredName, (v) => (p.nickname = v));
    copy(z.string().max(128), l.occupation, (v) => (p.role = v));
    copy(
      z.string().max(1000),
      l.interests,
      (v) =>
        (p.interests = v
          .split(/[\n，,、]/)
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 30)),
    );
    p.replyLanguage =
      l.responseLanguage === "zh-CN"
        ? "简体中文"
        : l.responseLanguage === "en-US"
          ? "English"
          : "自动";
    p.replyStyle =
      l.responseLength === "concise"
        ? "direct"
        : l.responseLength === "detailed"
          ? "detailed"
          : l.responseTone === "friendly"
            ? "friendly"
            : "normal";
  }
  return p;
}
