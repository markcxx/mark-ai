import { useLocale, useLabels } from "@/hooks/useLabels";
import { useState } from "react";
import { ArrowUpRight, ChevronRight, Blocks, Plus, X } from "lucide-react";
import { setPrefs, useSettings } from "@/stores/settings";
import { currentOptions, setOptions, useChat } from "@/stores/chat";
import { useAvailableModels } from "@/stores/providers";
import { ui } from "@/stores/ui";
import { Hint, IconButton } from "@/components/ui/Controls";
import { Brand, ModelIcon } from "@/components/ui/Identity";
import { Composer } from "./composer/Composer";
import { WorkspaceGuide } from "./WorkspaceGuide";
import { Recent } from "./Recent";

function ModelShelf() {
  const label = useLabels();
  const models = useAvailableModels();
  const current = useChat((s) => currentOptions(s).modelId);
  const favorites = useSettings((s) => s.favorites);
  const top = [
    ...new Map(
      models
        .filter((m) => !m.image)
        .map((m) => [m.logo, m.id] as const)
        .reverse(),
    ).values(),
  ].reverse();
  const ordered = [...new Set([...favorites, current, ...top, ...models.map((m) => m.id)])].flatMap(
    (id) => models.filter((m) => m.id === id),
  );
  return (
    <div className="model-shelf row">
      <span>{label("常用")}</span>
      <div
        className="shelf-options row flex-one"
        onScroll={(e) => {
          const el = e.currentTarget;
          el.classList.toggle("at-end", el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
        }}
      >
        {ordered.slice(0, 4).map((m) => (
          <Hint label={m.description} key={m.id} side="bottom">
            <button
              className="row"
              aria-pressed={current === m.id}
              onClick={() => {
                setOptions({ modelId: m.id });
                ui.focus();
              }}
            >
              <ModelIcon id={m.id} size={16} />
              <span className="latin">{m.name}</span>
            </button>
          </Hint>
        ))}
      </div>
      <IconButton
        icon={X}
        label={label("收起常用模型")}
        size={14}
        onClick={() => setPrefs({ suggestModels: false })}
      />
    </div>
  );
}

export function Welcome() {
  const label = useLabels();
  const [closed, hide] = useState(false);
  const { showRecent, showSuggestions, suggestModels, nickname, userName, guidePlacement } =
    useSettings();
  const locale = useLocale();
  const name = nickname.trim() || userName.trim().split(" ")[0];

  const [greeting] = useState(() => {
    const hour = new Date().getHours();
    return hour < 6
      ? "你好"
      : hour < 11
        ? "早上好"
        : hour < 14
          ? "中午好"
          : hour < 18
            ? "下午好"
            : "晚上好";
  });
  return (
    <div className="welcome">
      <div className="welcome-inner" data-recent={showRecent}>
        <div className="welcome-heading row">
          {guidePlacement === "left" && <WorkspaceGuide />}
          <div className="flex-one">
            <Brand size={23} />
            <h1>
              {locale !== "en"
                ? label(greeting) + "，" + (name || "朋友") + "。"
                : label(greeting) + ", " + (name || "there") + "."}
            </h1>
          </div>
          {showSuggestions && !closed && (
            <div className="sample-prompt row">
              <button className="row" onClick={() => ui.navigate("tools")}>
                <Blocks size={15} />
                <span>{label("输入 / 加载技能")}</span>
                <i />
                {label("浏览技能")}
                <ChevronRight size={12} />
              </button>
              <IconButton
                label={label("关闭快捷提问")}
                icon={X}
                size={14}
                onClick={() => hide(true)}
              />
            </div>
          )}
          {guidePlacement === "right" && <WorkspaceGuide right />}
        </div>
        <Composer welcome />
        {suggestModels && <ModelShelf />}
        {showRecent && <Recent />}
      </div>
      <Hint label={label("快捷提问")}>
        <button
          aria-label={label("快捷提问")}
          className="home-quick"
          onClick={() => ui.show({ type: "examples" })}
        >
          <Plus size={19} />
          <ArrowUpRight size={18} />
        </button>
      </Hint>
    </div>
  );
}
