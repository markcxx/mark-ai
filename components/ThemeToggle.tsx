"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSettingsStore } from "@/stores/useSettingsStore";

export function ThemeToggle({ persist = true }: { persist?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const updateGeneral = useSettingsStore((state) => state.updateGeneral);
  const isDark = resolvedTheme === "dark";
  const nextTheme = isDark ? "light" : "dark";
  const label = isDark ? "切换到亮色模式" : "切换到暗色模式";

  return (
    <button
      aria-label={label}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-black/[0.055] hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 dark:text-gray-400 dark:hover:bg-white/[0.08] dark:hover:text-gray-100 md:h-8 md:w-8"
      data-markai-tooltip={label}
      onClick={() => {
        setTheme(nextTheme);
        if (persist) updateGeneral({ themeMode: nextTheme });
      }}
      suppressHydrationWarning
      type="button"
    >
      {isDark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
