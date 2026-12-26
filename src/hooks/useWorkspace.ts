import { useRuntime } from "@/stores/runtime";
import { useLocale } from "./useLabels";
import { useEffect, useLayoutEffect } from "react";
import { openSettings, useStudio, leaveStudio } from "@/stores/studio";
import { useSettings } from "@/stores/settings";
import { activeThread, newThread, useChat } from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { useMatch } from "./useViewport";

export function useAppearance() {
  useEffect(() => {
    // Radix restores focus when a menu closes. Only a keyboard interaction should
    // keep the row exposed after the pointer moves to a different message.
    const root = document.documentElement;
    const keyboard = () => {
      root.dataset.input = "keyboard";
    };
    const pointer = () => {
      if (root.dataset.input !== "pointer") root.dataset.input = "pointer";
    };
    window.addEventListener("keydown", keyboard, true);
    window.addEventListener("pointermove", pointer, { passive: true });
    window.addEventListener("pointerdown", pointer, { passive: true });
    return () => {
      window.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("pointermove", pointer);
      window.removeEventListener("pointerdown", pointer);
    };
  }, []);
  const locale = useLocale();
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const systemDark = useMatch("(prefers-color-scheme:dark)");
  const {
    theme,
    accent,
    density,
    reducedMotion,
    fontSize,
    neutral,
    codeTheme,
    diagramTheme,
    actionVisibility,
    lightDocs,
    customColor,
    motion,
    fontFamily,
    fontFallback,
    monoFont,
    monoFallback,
    antialias,
    transition,
    codeSize,
    showLinkIcon,
    showModelIcon,
    codeCopy,
    cornerRadius,
    canvasTexture,
    messageStyle,
    contentWidth,
  } = useSettings();
  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.accent = accent;
    root.dataset.neutral = neutral;
    root.dataset.motion = motion;
    root.dataset.transition = transition;
    root.dataset.linkIcon = String(showLinkIcon);
    root.dataset.modelIcon = String(showModelIcon);
    root.dataset.codeCopy = codeCopy;
    root.dataset.antialias = String(antialias);
    root.dataset.radius = cornerRadius;
    root.dataset.texture = canvasTexture;
    root.dataset.messageStyle = messageStyle;
    root.dataset.contentWidth = contentWidth;
    const fonts = (body: string, extra: string[], fallback: string) =>
      [body, ...extra]
        .filter((font) => font !== "default" && font)
        .map((font) => JSON.stringify(font) + ", ")
        .join("") + fallback;
    root.style.setProperty(
      "--font",
      fonts(
        fontFamily,
        fontFallback,
        '"Noto Sans SC Variable", "PingFang SC", system-ui, sans-serif',
      ),
    );
    root.style.setProperty(
      "--mono",
      fonts(monoFont, monoFallback, '"SFMono-Regular", Consolas, "Liberation Mono", monospace'),
    );
    root.style.setProperty("--code-font", codeSize + "px");
    root.style.setProperty("--custom-accent", customColor);
    const [red, green, blue] = [1, 3, 5].map((i) => parseInt(customColor.slice(i, i + 2), 16));
    root.style.setProperty(
      "--custom-ink",
      red * 0.299 + green * 0.587 + blue * 0.114 > 148 ? "#161616" : "#fff",
    );
    root.dataset.code = codeTheme;
    root.dataset.diagram = diagramTheme;
    root.dataset.actions = actionVisibility;
    root.dataset.lightDocs = String(lightDocs);
    root.dataset.density = density;
    root.dataset.reduceMotion = String(reducedMotion);
    root.style.setProperty("--chat-font", fontSize + "px");
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", resolved === "dark" ? "#0e0f11" : "#f7f7f8");
  }, [
    resolved,
    accent,
    density,
    reducedMotion,
    fontSize,
    neutral,
    codeTheme,
    diagramTheme,
    actionVisibility,
    lightDocs,
    customColor,
    motion,
    fontFamily,
    fontFallback,
    monoFont,
    monoFallback,
    antialias,
    transition,
    codeSize,
    showLinkIcon,
    showModelIcon,
    codeCopy,
    cornerRadius,
    canvasTexture,
    messageStyle,
    contentWidth,
  ]);
  return resolved;
}

export function useShortcuts() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        useRuntime.getState().auth ||
        e.isComposing ||
        e.defaultPrevented ||
        document.querySelector(".pswp")
      )
        return;
      const state = useView.getState();
      const prefs = useSettings.getState();
      if (!prefs.enableShortcuts && e.key !== "Escape") return;
      const cmd = e.metaKey || e.ctrlKey,
        key = e.key.toLowerCase();
      if (useStudio.getState().route) {
        if (
          state.modal ||
          document.querySelector(".floating[data-state=open], .studio-drawer, [data-app-modal]")
        )
          return;
        if (key === "escape") leaveStudio();
        if (cmd && key === "k") {
          e.preventDefault();
          document.querySelector<HTMLInputElement>(".directory-search input")?.focus();
        }
        if (cmd && key === "/") {
          e.preventDefault();
          openSettings("shortcuts");
        }
        return;
      }
      if (
        cmd &&
        key === "k" &&
        e.shiftKey === (useSettings.getState().searchShortcut === "shift-k")
      ) {
        e.preventDefault();
        ui.show(state.modal?.type === "search" ? null : { type: "search" });
        return;
      }
      if (state.modal || state.drawer) return;
      const matches = (setting: string) =>
        !!cmd && !e.altKey && (e.shiftKey ? "shift+" : "") + key === setting.toLowerCase();
      const entering =
        e.target instanceof HTMLElement &&
        !!e.target.closest("input,textarea,select,[contenteditable=true]");
      if (matches(prefs.toggleSidebarShortcut)) {
        e.preventDefault();
        if (matchMedia("(max-width: 767px)").matches) ui.drawer(true);
        else useSettings.setState({ collapsed: !prefs.collapsed });
        return;
      }
      if (
        prefs.focusInputShortcut === "/"
          ? key === "/" && !cmd && !entering
          : matches(prefs.focusInputShortcut)
      ) {
        e.preventDefault();
        if (state.view !== "chats" || state.section !== "chat") ui.navigate("chats");
        ui.focus();
        return;
      }
      if (matches(prefs.newChatShortcut)) {
        e.preventDefault();
        newThread();
      }
      if (cmd && key === "/") {
        e.preventDefault();
        openSettings("shortcuts");
      }
      if (cmd && key === ",") {
        e.preventDefault();
        openSettings();
      }
      if (cmd && key === "f" && state.view === "chats" && activeThread(useChat.getState())) {
        e.preventDefault();
        ui.find(true);
      }
      if (key === "escape" && !document.querySelector(".floating[data-state=open]")) {
        if (state.find) ui.find(false);
        else if (state.selectMode) ui.select();
        else if (state.panel) ui.panel(null);
        else if (state.view !== "chats") ui.navigate("chats");
        else if (state.section !== "chat") ui.section("chat");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
