"use client";

import { useEffect, useState, type ReactNode } from "react";

import { useSettingsStore } from "@/stores/useSettingsStore";

import { AgentAvatar } from "./AgentAvatar";

const WELCOME_TEXT = "你好，我是 MarkAI。今天想聊点什么？";

function AnimatedAgentLogo() {
  const reduceMotion = useSettingsStore((state) => state.general.reduceMotion);
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center md:h-18 md:w-18">
      <AgentAvatar
        ambient
        animate
        expression="mefiant"
        followPointer
        interactive
        playful
        reduceMotion={reduceMotion}
        size={68}
        state="idle"
      />
    </div>
  );
}

function TypewriterText({ text }: { text: string }) {
  const [visibleLength, setVisibleLength] = useState(0);
  const done = visibleLength >= text.length;

  useEffect(() => {
    const interval = window.setInterval(() => {
      setVisibleLength((length) => {
        if (length >= text.length) {
          window.clearInterval(interval);
          return length;
        }

        return length + 1;
      });
    }, 52);

    return () => window.clearInterval(interval);
  }, [text]);

  return (
    <p aria-label={text} className="mt-1.5 min-h-5 text-sm text-gray-500 dark:text-gray-400">
      <span aria-hidden="true">{text.slice(0, visibleLength)}</span>
      {!done && (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-block h-3.5 w-px translate-y-0.5 bg-gray-400 dark:bg-gray-500"
        />
      )}
    </p>
  );
}

export function WelcomePanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full max-w-[740px] flex-col items-center px-0 md:px-4">
      <div className="mb-6 flex items-center gap-3 md:mb-7 md:gap-3.5">
        <AnimatedAgentLogo />
        <div className="min-w-0">
          <h1 className="font-jakarta text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 md:text-[28px]">
            MARKAI
          </h1>
          <TypewriterText text={WELCOME_TEXT} />
        </div>
      </div>
      {children}
    </div>
  );
}
