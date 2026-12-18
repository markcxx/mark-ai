"use client";

import dynamic from "next/dynamic";
import { Check } from "lucide-react";
import { useTheme } from "next-themes";

import { AppNumberInput } from "@/components/ui/AppNumberInput";
import { AppSelect } from "@/components/ui/AppSelect";
import { AppSliderWithInput } from "@/components/ui/AppSliderWithInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { isImageGenerationModel } from "@/lib/chat/image-models";
import { SPEECH_VOICES, SYSTEM_SPEECH_VOICE } from "@/lib/chat/speech-voices";
import type { CodeTheme, PrimaryColor } from "@/lib/settings";
import { cn } from "@/lib/utils";
import {
  CODE_THEMES,
  MERMAID_PALETTES,
  type MermaidTheme,
} from "@/lib/visualization/theme-catalog";
import { useSettingsStore } from "@/stores/useSettingsStore";
import { useUIStore } from "@/stores/useUIStore";
import { ModelSelect } from "../ModelSelect";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import { ThemeModeChoices } from "./ThemeModeChoices";

const CodeThemePreview = dynamic(() => import("./CodeThemePreview"), { ssr: false });
const DiagramThemePreview = dynamic(() => import("./DiagramThemePreview"), { ssr: false });

const primaryColors: Array<{ color: string; id: PrimaryColor; label: string }> = [
  { id: "black", color: "#111827", label: "黑色" },
  { id: "blue", color: "#2563eb", label: "蓝色" },
  { id: "indigo", color: "#4f46e5", label: "靛青" },
  { id: "violet", color: "#7c3aed", label: "紫色" },
  { id: "magenta", color: "#c026d3", label: "洋红" },
  { id: "red", color: "#dc2626", label: "红色" },
  { id: "orange", color: "#ea580c", label: "橙色" },
  { id: "green", color: "#16a34a", label: "绿色" },
  { id: "cyan", color: "#0891b2", label: "青色" },
];

const codeThemes: Array<{ id: CodeTheme; label: string }> = [
  { id: "one", label: "One" },
  { id: "vscode", label: "VS Code" },
  { id: "material", label: "Material" },
  { id: "gruvbox", label: "Gruvbox" },
  { id: "solarized", label: "Solarized" },
  { id: "github", label: "GitHub" },
  { id: "duotone", label: "Duotone" },
  ...CODE_THEMES,
];

const ADAPTIVE_CODE_THEMES = new Set([
  "one",
  "vscode",
  "material",
  "gruvbox",
  "solarized",
  "github",
  "duotone",
]);

export function AppearanceSettings() {
  const general = useSettingsStore((state) => state.general);
  const update = useSettingsStore((state) => state.updateGeneral);
  const { setTheme } = useTheme();
  const adaptiveCodeTheme = ADAPTIVE_CODE_THEMES.has(general.codeTheme);

  return (
    <div>
      <SettingsGroup collapsibleOnMobile title="界面外观">
        <SettingRow description="可跟随操作系统自动切换浅色或深色界面" title="主题模式">
          <ThemeModeChoices
            onChange={(themeMode) => {
              update({ themeMode });
              setTheme(themeMode);
            }}
            value={general.themeMode}
          />
        </SettingRow>
        <SettingRow description="用于按钮、滑杆和交互高亮，默认为中性黑/白" title="主题色">
          <div
            aria-label="主题色"
            className="flex flex-wrap gap-2 sm:justify-end"
            role="radiogroup"
          >
            {primaryColors.map((item) => {
              const selected = general.primaryColor === item.id;
              return (
                <button
                  aria-checked={selected}
                  aria-label={item.label}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 ring-offset-white transition-transform hover:scale-105 md:h-7 md:w-7 dark:ring-offset-[#111214]",
                    selected && "ring-2 ring-gray-400 dark:ring-gray-500",
                  )}
                  data-markai-tooltip={item.label}
                  key={item.id}
                  onClick={() => update({ primaryColor: item.id })}
                  role="radio"
                  style={{ backgroundColor: item.color }}
                  type="button"
                >
                  {selected && <Check className="text-white" size={13} />}
                </button>
              );
            })}
          </div>
        </SettingRow>
        <SettingRow description="影响 AI 回复正文，不影响导航栏与侧边栏" title="对话字号">
          <AppSliderWithInput
            className="w-full sm:w-[240px]"
            max={20}
            min={12}
            onChange={(value) => update({ chatFontSize: Number(value) })}
            value={general.chatFontSize}
          />
        </SettingRow>
        <SettingRow description="调整工作区列表和消息的留白节奏" title="界面密度">
          <SegmentedControl
            className="w-full sm:w-auto"
            onChange={(density) => update({ density })}
            options={[
              { label: "紧凑", value: "compact" },
              { label: "默认", value: "comfortable" },
              { label: "宽松", value: "spacious" },
            ]}
            value={general.density}
          />
        </SettingRow>
        <SettingRow description="关闭大部分装饰性动画与过渡效果" title="减少动画">
          <ToggleSwitch
            aria-label="减少动画"
            checked={general.reduceMotion}
            onChange={(reduceMotion) => update({ reduceMotion })}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        collapsibleOnMobile
        description="下方预览与对话中的代码块、图表效果同步更新"
        title="代码与图表"
      >
        <SettingRow description="选择对话中代码块的语法高亮配色" title="代码高亮主题">
          <div className="w-full sm:w-[220px]">
            <AppSelect
              aria-label="代码高亮主题"
              onChange={(value) => {
                if (typeof value === "string") update({ codeTheme: value as CodeTheme });
              }}
              options={codeThemes.map((item) => ({ label: item.label, value: item.id }))}
              style={{ width: "100%" }}
              value={general.codeTheme}
            />
          </div>
        </SettingRow>
        <div className="border-b border-gray-100 py-4 dark:border-white/[0.06]">
          <CodeThemePreview />
        </div>
        <SettingRow
          description="适用于 One、VS Code 等自适应主题；其他主题使用各自的明暗配色"
          title="代码块明暗模式"
        >
          <SegmentedControl
            className="w-full sm:w-auto"
            disabled={!adaptiveCodeTheme}
            onChange={(codeColorMode) => update({ codeColorMode })}
            options={[
              { label: "跟随界面", value: "auto" },
              { label: "固定亮色", value: "light" },
              { label: "固定暗色", value: "dark" },
            ]}
            value={general.codeColorMode}
          />
        </SettingRow>
        <SettingRow description="在代码块左侧显示行号" title="显示代码行号">
          <ToggleSwitch
            aria-label="显示代码行号"
            checked={general.codeLineNumbers}
            onChange={(codeLineNumbers) => update({ codeLineNumbers })}
          />
        </SettingRow>
        <SettingRow description="超宽代码自动折行，避免横向滚动" title="代码自动换行">
          <ToggleSwitch
            aria-label="代码自动换行"
            checked={general.codeWrap}
            onChange={(codeWrap) => update({ codeWrap })}
          />
        </SettingRow>
        <SettingRow description="超出该行数时自动折叠；设为 0 表示永不自动折叠" title="长代码折叠阈值">
          <AppNumberInput
            className="w-28"
            max={100}
            min={0}
            onChange={(value) => update({ codeCollapseLines: Number(value ?? 0) })}
            value={general.codeCollapseLines}
          />
        </SettingRow>
        <SettingRow description="应用于流程图、时序图、脑图及导出图片" title="Mermaid 图表主题">
          <div className="w-full sm:w-[220px]">
            <AppSelect
              aria-label="Mermaid 图表主题"
              onChange={(value) => update({ mermaidTheme: value as MermaidTheme })}
              options={[
                { label: "跟随界面", value: "auto" },
                ...Object.keys(MERMAID_PALETTES).map((id) => ({
                  value: id,
                  label: id
                    .split("-")
                    .map((word) => word[0].toUpperCase() + word.slice(1))
                    .join(" "),
                })),
              ]}
              style={{ width: "100%" }}
              value={general.mermaidTheme}
            />
          </div>
        </SettingRow>
        <div className="pt-4">
          <DiagramThemePreview />
        </div>
      </SettingsGroup>
    </div>
  );
}

export function ChatSettings() {
  const general = useSettingsStore((state) => state.general);
  const update = useSettingsStore((state) => state.updateGeneral);

  return (
    <SettingsGroup title="对话行为">
      <SettingRow description="模型输出新内容时自动跟随滚动到底部" title="流式输出自动滚动">
        <ToggleSwitch
          aria-label="流式输出自动滚动"
          checked={general.autoScroll}
          onChange={(autoScroll) => update({ autoScroll })}
        />
      </SettingRow>
      <SettingRow description="控制流式生成正文时的文字出现方式" title="回复动画">
        <SegmentedControl
          className="w-full sm:w-auto"
          onChange={(responseAnimation) => update({ responseAnimation })}
          options={[
            { label: "关闭", value: "none" },
            { label: "淡入", value: "fade" },
            { label: "平滑", value: "smooth" },
          ]}
          value={general.responseAnimation}
        />
      </SettingRow>
      <SettingRow description="关闭后，重新生成会保留旧回答并提供版本切换" title="覆盖旧回答">
        <ToggleSwitch
          aria-label="覆盖旧回答"
          checked={general.overwriteRegeneratedResponse}
          onChange={(overwriteRegeneratedResponse) => update({ overwriteRegeneratedResponse })}
        />
      </SettingRow>
      <SettingRow description="“自动”会在生成时展开，结束后保留面板状态" title="思考面板">
        <SegmentedControl
          className="w-full sm:w-auto"
          onChange={(thinkingDisplay) => update({ thinkingDisplay })}
          options={[
            { label: "自动", value: "auto" },
            { label: "默认折叠", value: "collapsed" },
            { label: "始终展开", value: "expanded" },
          ]}
          value={general.thinkingDisplay}
        />
      </SettingRow>
      <SettingRow description="在每条助手消息底部展示 Token 消耗与生成耗时" title="显示 Token 与耗时统计">
        <ToggleSwitch
          aria-label="显示 Token 与耗时统计"
          checked={general.showMessageStats}
          onChange={(showMessageStats) => update({ showMessageStats })}
        />
      </SettingRow>
      <SettingRow description="新建对话时默认开启实时联网检索" title="默认启用联网搜索">
        <ToggleSwitch
          aria-label="默认启用联网搜索"
          checked={general.defaultWebSearch}
          onChange={(defaultWebSearch) => update({ defaultWebSearch })}
        />
      </SettingRow>
      <SettingRow description="让对话内容与输入框展开至完整工作区宽度" title="默认宽屏对话">
        <ToggleSwitch
          aria-label="默认宽屏对话"
          checked={general.wideChatMode}
          onChange={(wideChatMode) => update({ wideChatMode })}
        />
      </SettingRow>
    </SettingsGroup>
  );
}

export function SpeechSettings() {
  const speech = useSettingsStore((state) => state.speech);
  const update = useSettingsStore((state) => state.updateSpeech);

  return (
    <SettingsGroup title="语音朗读">
      <SettingRow description="用于消息语音朗读，修改后会自动保存" title="默认音色">
        <div className="w-full sm:w-[260px]">
          <AppSelect
            aria-label="默认音色"
            classNames={{ item: "min-h-9", list: "max-h-[min(480px,var(--available-height))]" }}
            onChange={(value) => {
              if (typeof value === "string") update({ voice: value as typeof speech.voice });
            }}
            options={[
              { label: "系统默认", value: SYSTEM_SPEECH_VOICE },
              ...SPEECH_VOICES.map((voice) => ({
                label: `${voice.label} · ${voice.value}`,
                value: voice.value,
              })),
            ]}
            style={{ width: "100%" }}
            value={speech.voice}
          />
        </div>
      </SettingRow>
    </SettingsGroup>
  );
}

export function ServiceModelSettings() {
  const general = useSettingsStore((state) => state.general);
  const update = useSettingsStore((state) => state.updateGeneral);
  const availableModels = useUIStore((state) => state.availableModels);
  const providerNames = useUIStore((state) => state.providerNames);
  const loading = useUIStore((state) => state.isLoadingModels);
  return (
    <SettingsGroup description="用于对话之外的辅助任务，不会替换当前聊天模型。" title="辅助模型">
      <SettingRow
        description="系统默认由服务端配置；也可以跟随消息或固定到指定模型"
        title="翻译模型"
      >
        <ModelSelect
          label="翻译模型"
          loading={loading}
          models={availableModels.filter((model) => !isImageGenerationModel(model.id))}
          onChange={(translationModelKey) => update({ translationModelKey })}
          options={[
            { key: "__system__", label: "系统默认", description: "使用服务端配置的翻译模型" },
            { key: "", label: "跟随消息模型", description: "使用生成原消息的模型" },
          ]}
          providerNames={providerNames}
          value={general.translationModelKey}
        />
      </SettingRow>
    </SettingsGroup>
  );
}

export function HotkeySettings() {
  const general = useSettingsStore((state) => state.general);
  const update = useSettingsStore((state) => state.updateGeneral);
  return (
    <>
      <SettingsGroup collapsibleOnMobile title="自定义快捷键">
        <SettingRow description="切换输入框发送消息的键盘组合" title="发送快捷键">
          <SegmentedControl
            className="w-full sm:w-auto"
            onChange={(sendShortcut) => update({ sendShortcut })}
            options={[
              { label: "Enter 发送", value: "enter" },
              { label: "Ctrl/Cmd + Enter", value: "mod-enter" },
            ]}
            value={general.sendShortcut}
          />
        </SettingRow>
        <SettingRow description="Windows 和 Linux 使用 Ctrl，macOS 使用 Cmd" title="命令中心快捷键">
          <div className="w-full sm:w-[220px]">
            <AppSelect
              aria-label="命令中心快捷键"
              onChange={(value) => {
                if (typeof value === "string") {
                  update({
                    commandCenterShortcut: value as typeof general.commandCenterShortcut,
                  });
                }
              }}
              options={[
                { label: "Ctrl / Cmd + K", value: "mod-k" },
                { label: "Ctrl / Cmd + Shift + K", value: "mod-shift-k" },
                { label: "Ctrl / Cmd + /", value: "mod-slash" },
              ]}
              style={{ width: "100%" }}
              value={general.commandCenterShortcut}
            />
          </div>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup collapsibleOnMobile title="基础操作">
        <SettingRow title="输入换行">
          <kbd className="inline-flex rounded-md border border-gray-200/80 bg-gray-50 px-2 py-0.5 font-jakarta text-xs text-gray-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-gray-300">
            Shift + Enter
          </kbd>
        </SettingRow>
        <SettingRow title="关闭弹窗">
          <kbd className="inline-flex rounded-md border border-gray-200/80 bg-gray-50 px-2 py-0.5 font-jakarta text-xs text-gray-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-gray-300">
            Esc
          </kbd>
        </SettingRow>
        <SettingRow title="移动焦点">
          <kbd className="inline-flex rounded-md border border-gray-200/80 bg-gray-50 px-2 py-0.5 font-jakarta text-xs text-gray-600 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-gray-300">
            Tab / Shift + Tab
          </kbd>
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
