"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { ThemeMode } from "@/lib/settings";

export function ThemeModeChoices({
  value,
  onChange,
}: {
  value: ThemeMode;
  onChange: (value: ThemeMode) => void;
}) {
  return (
    <SegmentedControl<ThemeMode>
      className="w-full sm:w-auto [&_button]:gap-1.5 [&_button]:px-2.5 [&_button]:text-xs sm:[&_button]:text-sm"
      onChange={onChange}
      options={[
        {
          value: "light",
          label: (
            <>
              <Sun aria-hidden="true" size={14} />
              <span>浅色</span>
            </>
          ),
        },
        {
          value: "dark",
          label: (
            <>
              <Moon aria-hidden="true" size={14} />
              <span>深色</span>
            </>
          ),
        },
        {
          value: "system",
          label: (
            <>
              <Laptop aria-hidden="true" size={14} />
              <span>跟随系统</span>
            </>
          ),
        },
      ]}
      value={value}
    />
  );
}
