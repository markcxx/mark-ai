import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Gauge,
  LayoutGrid,
  Monitor,
  Moon,
  Plus,
  Rows2,
  Rows3,
  Rows4,
  Sparkles,
  Sun,
  Type,
  Waves,
  X,
} from "lucide-react";
import { setPrefs, useSettings } from "@/stores/settings";
import { Hint, IconButton, Menu, MenuItem, Picker, Segments } from "@/components/ui/Controls";
import { Jump, OptionDot, Section } from "@/components/studio/Elements";
import { ui } from "@/stores/ui";
import type { Preferences } from "@/lib/types";
import { Row, SwitchRow } from "./Rows";
import { SizeControl, TalkSample } from "./ChatSamples";
import "@/styles/display.css";

const accents = [
  ["black", "默认", "var(--text)"],
  ["red", "红色", "#d53b42"],
  ["orange", "橙色", "#e56414"],
  ["gold", "琥珀", "#d68e13"],
  ["lemon", "黄色", "#e4b612"],
  ["lime", "青柠", "#8fbe25"],
  ["green", "绿色", "#18945a"],
  ["teal", "青色", "#159e9c"],
  ["sky", "天蓝", "#0a9be7"],
  ["blue", "蓝色", "#2666dc"],
  ["indigo", "靛青", "#4f46e5"],
  ["violet", "紫色", "#8453d3"],
  ["pink", "粉色", "#ee56a0"],
  ["rose", "玫红", "#ce365d"],
] as const;
const neutrals = [
  ["gray", "中性灰", "#949498"],
  ["cool", "雾蓝", "#73869d"],
  ["zinc", "冷灰", "#8e9bb0"],
  ["sage", "鼠尾草", "#879c93"],
  ["stone", "岩灰", "#89837d"],
  ["sand", "暖灰", "#afa392"],
  ["warm", "浅棕", "#af8e7d"],
] as const;

const presets: {
  id: string;
  name: string;

  swatches: [string, string, string];
  patch: Partial<Preferences>;
}[] = [
  {
    id: "feishu",
    name: "晴空蓝",
    swatches: ["#f1f4f7", "#2666dc", "#ffffff"],
    patch: { theme: "light", accent: "blue", neutral: "cool", canvasTexture: "plain" },
  },
  {
    id: "markai",
    name: "陶橙",
    swatches: ["#f9f4f0", "#be5116", "#fffbf7"],
    patch: { theme: "light", accent: "orange", neutral: "warm", canvasTexture: "glow" },
  },
  {
    id: "paper",
    name: "极简纸感",
    swatches: ["#f6f4f0", "#222222", "#ffffff"],
    patch: { theme: "light", accent: "black", neutral: "sand", canvasTexture: "plain" },
  },
  {
    id: "midnight",
    name: "午夜",
    swatches: ["#101115", "#4f46e5", "#1c1d21"],
    patch: { theme: "dark", accent: "indigo", neutral: "zinc", canvasTexture: "glow" },
  },
  {
    id: "bamboo",
    name: "青黛",
    swatches: ["#f0f4f2", "#0f8074", "#ffffff"],
    patch: { theme: "light", accent: "teal", neutral: "sage", canvasTexture: "dots" },
  },
];

const sans = [
  "PingFang SC",
  "Noto Sans SC Variable",
  "Microsoft YaHei",
  "Hiragino Sans GB",
  "Helvetica Neue",
  "Arial",
  "Georgia",
  "system-ui",
];
const mono = [
  "SFMono-Regular",
  "Menlo",
  "Monaco",
  "Consolas",
  "Cascadia Code",
  "Fira Code",
  "JetBrains Mono",
  "Courier New",
];

function MiniWorkspace({ dark = false }: { dark?: boolean }) {
  return (
    <span className="mode-window" data-dark={dark}>
      <span className="mode-rail">
        <b />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="mode-body">
        <span />
        <b />
        <i />
        <i />
        <i />
        <em />
      </span>
    </span>
  );
}

function FamilyControls({ code = false }: { code?: boolean }) {
  const s = useSettings();
  const name = code ? "等宽字体" : "界面字体";
  const options = code ? mono : sans;
  const setting = code ? s.monoFont : s.fontFamily;
  const fallback = code ? s.monoFallback : s.fontFallback;
  const available = options.filter((item) => item !== setting && !fallback.includes(item));
  const apply = (items: string[]) =>
    setPrefs(code ? { monoFallback: items } : { fontFallback: items });
  function move(i: number, delta: number) {
    const next = fallback.slice();
    next.splice(i + delta, 0, ...next.splice(i, 1));
    apply(next);
  }
  return (
    <>
      <Row title={name} help={code ? "用于代码块、控制台与文本预览" : "优先使用设备中已安装的字体"}>
        <Picker
          label={name}
          value={setting}
          items={[["default", "跟随系统"], ...options.map((id) => [id, id] as const)]}
          onChange={(value) => {
            setPrefs(code ? { monoFont: value } : { fontFamily: value });
            apply(fallback.filter((item) => item !== value));
          }}
        />
      </Row>
      {setting !== "default" && (
        <Row
          title={code ? "等宽回退字体" : "回退字体"}
          help="当首选字体缺少字形时，按此顺序尝试其他字体"
        >
          <div className="font-list">
            {fallback.map((item, index) => (
              <div key={item} className="row">
                <span className="truncate flex-one">{item}</span>
                <IconButton
                  size={14}
                  icon={ChevronUp}
                  disabled={index === 0}
                  label={"上移 " + item}
                  onClick={() => move(index, -1)}
                />
                <IconButton
                  size={14}
                  icon={ChevronDown}
                  disabled={index === fallback.length - 1}
                  label={"下移 " + item}
                  onClick={() => move(index, 1)}
                />
                <IconButton
                  size={14}
                  icon={X}
                  label={"移除 " + item}
                  onClick={() => apply(fallback.filter((t) => item !== t))}
                />
              </div>
            ))}
            <Menu
              trigger={
                <button disabled={!available.length} className="btn">
                  <Plus />
                  添加{code ? "等宽" : ""}回退字体
                </button>
              }
            >
              {available.map((font) => (
                <MenuItem key={font} onSelect={() => apply([...fallback, font])}>
                  {font}
                </MenuItem>
              ))}
            </Menu>
          </div>
        </Row>
      )}
    </>
  );
}

export default function Display() {
  const s = useSettings();
  return (
    <>
      <Section
        title="主题"
        icon={Sparkles}
        tone="violet"
        aside={
          <Menu
            trigger={
              <button className="plain-btn preset-open" data-setting="主题预设">
                <Sparkles size={14} />
                主题预设
                <ChevronDown size={13} />
              </button>
            }
          >
            {presets.map((p) => (
              <MenuItem
                key={p.id}
                onSelect={() => setPrefs(p.patch)}
                checked={Object.entries(p.patch).every(([k, v]) => s[k as keyof Preferences] === v)}
              >
                <span className="row preset-entry">
                  <span className="row">
                    {p.swatches.map((color) => (
                      <i key={color} style={{ background: color }} />
                    ))}
                  </span>
                  {p.name}
                </span>
              </MenuItem>
            ))}
          </Menu>
        }
      >
        <div className="mode-options" data-setting="主题模式" role="group" aria-label="主题模式">
          {(
            [
              ["light", "浅色", Sun],
              ["dark", "深色", Moon],
              ["system", "跟随系统", Monitor],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              aria-label={label}
              aria-pressed={s.theme === id}
              onClick={() => setPrefs({ theme: id })}
            >
              <span className="theme-illustration" data-mode={id} aria-hidden>
                <MiniWorkspace />
                {id === "system" && <MiniWorkspace dark />}
              </span>
              <span className="mode-caption row">
                <Icon size={15} />
                {label}
                <i>{s.theme === id && <Check size={11} strokeWidth={3} />}</i>
              </span>
            </button>
          ))}
        </div>
        <Row title="主题色">
          <div className="hue-options">
            {accents.map(([id, name, color]) => (
              <OptionDot
                key={id}
                name={name}
                current={s.accent === id}
                color={color}
                onClick={() => setPrefs({ accent: id })}
              />
            ))}
            <Hint label="自定义主题色">
              <label
                className="custom-color"
                data-selected={s.accent === "custom"}
                style={s.accent === "custom" ? { background: s.customColor } : undefined}
              >
                {s.accent === "custom" ? <Check size={13} color="white" /> : <Plus size={13} />}
                <input
                  type="color"
                  aria-label="自定义主题色"
                  value={s.customColor}
                  onChange={(e) => setPrefs({ accent: "custom", customColor: e.target.value })}
                />
              </label>
            </Hint>
          </div>
        </Row>
        <Row title="中性色">
          <div className="hue-options neutral-samples">
            {neutrals.map(([id, name, color]) => (
              <OptionDot
                key={id}
                color={color}
                name={name}
                current={s.neutral === id}
                onClick={() => setPrefs({ neutral: id })}
              />
            ))}
          </div>
        </Row>
      </Section>
      <Section title="界面" icon={Monitor} tone="blue">
        <Row title="界面语言" help="应用于首页和导航菜单">
          <Picker
            label="界面语言"
            value={s.uiLocale}
            items={[
              ["auto", "跟随系统"],
              ["zh-CN", "简体中文"],
              ["zh-TW", "繁體中文"],
              ["en", "English"],
            ]}
            onChange={(uiLocale) => setPrefs({ uiLocale })}
          />
        </Row>
        <Row title="动画效果">
          <Segments
            label="动画效果"
            value={s.reducedMotion ? "off" : s.motion}
            onChange={(value) =>
              setPrefs({
                reducedMotion: value === "off",
                motion: value === "off" ? s.motion : value,
              })
            }
            items={[
              [
                "off",
                <>
                  <Ban size={15} />
                  关闭
                </>,
              ],
              [
                "agile",
                <>
                  <Gauge size={15} />
                  敏捷
                </>,
              ],
              [
                "smooth",
                <>
                  <Waves size={15} />
                  舒缓
                </>,
              ],
            ]}
          />
        </Row>
        <Row title="界面密度" help="调整侧边栏、消息及工具栏的间距">
          <Segments
            label="界面密度"
            items={[
              [
                "compact",
                <>
                  <Rows4 size={15} />
                  紧凑
                </>,
              ],
              [
                "comfortable",
                <>
                  <Rows3 size={15} />
                  适中
                </>,
              ],
              [
                "spacious",
                <>
                  <Rows2 size={15} />
                  宽松
                </>,
              ],
            ]}
            value={s.density}
            onChange={(density) => setPrefs({ density })}
          />
        </Row>
        <Row title="背景质感" help="应用于首页和设置页">
          <Segments
            label="背景质感"
            value={s.canvasTexture}
            items={[
              ["plain", "纯净"],
              ["dots", "细微点阵"],
              ["glow", "柔和光晕"],
            ]}
            onChange={(canvasTexture) => setPrefs({ canvasTexture })}
          />
        </Row>
        <Row title="界面圆角" help="控制按钮、输入框与卡片容器的圆角弧度">
          <Segments
            label="界面圆角"
            value={s.cornerRadius}
            items={[
              ["sharp", "利落"],
              ["default", "标准"],
              ["round", "柔和"],
            ]}
            onChange={(cornerRadius) => setPrefs({ cornerRadius })}
          />
        </Row>
        <Row title="消息样式" help="自定义对话区中提问与回复的视觉呈现风格">
          <Segments
            label="消息样式"
            value={s.messageStyle}
            items={[
              ["bubble", "气泡式"],
              ["document", "文档流"],
              ["card", "卡片式"],
            ]}
            onChange={(messageStyle) => setPrefs({ messageStyle })}
          />
        </Row>
        <Row title="内容阅读宽度" help="平衡单行字数与大屏空间利用率">
          <Segments
            label="内容阅读宽度"
            value={s.contentWidth}
            items={[
              ["compact", "紧凑"],
              ["standard", "标准"],
              ["wide", "舒展"],
            ]}
            onChange={(contentWidth) => setPrefs({ contentWidth })}
          />
        </Row>
        <SwitchRow
          title="以浅色查看文档"
          help="深色模式下，文档和表格仍使用浅色背景"
          value={s.lightDocs}
          change={(lightDocs) => setPrefs({ lightDocs })}
        />
      </Section>

      <Section title="字体" icon={Type} tone="cyan">
        <FamilyControls />
        <FamilyControls code />
        <SwitchRow
          title="字体抗锯齿"
          help="优化部分系统下的文字边缘"
          value={s.antialias}
          change={(antialias) => setPrefs({ antialias })}
        />
        <SizeControl />
        <TalkSample />
      </Section>

      <Section title="侧边栏与首页" icon={LayoutGrid} tone="emerald">
        <Row title="侧边栏布局" help="调整入口顺序、显示项目与话题图标">
          <Jump onClick={() => ui.show({ type: "customize" })}>自定义侧边栏</Jump>
        </Row>
        <SwitchRow
          title="侧边栏助理"
          value={s.assistantList}
          change={(assistantList) => setPrefs({ assistantList })}
        />
        <Row title="小浣熊位置" help="点击输入框上的小浣熊可以快速找到助理和工具。">
          <Picker
            label="小浣熊位置"
            value={s.guidePlacement}
            items={[
              ["left", "输入框左上"],
              ["right", "输入框右上"],
              ["off", "隐藏"],
            ]}
            onChange={(guidePlacement) => setPrefs({ guidePlacement })}
          />
        </Row>
        <SwitchRow
          title="常用模型"
          value={s.suggestModels}
          change={(suggestModels) => setPrefs({ suggestModels })}
        />
        <SwitchRow
          title="显示快捷提问"
          value={s.showSuggestions}
          change={(showSuggestions) => setPrefs({ showSuggestions })}
        />
        <SwitchRow
          title="新对话显示最近记录"
          value={s.showRecent}
          change={(showRecent) => setPrefs({ showRecent })}
        />
        {s.showRecent && (
          <Row title="最近记录数量">
            <Picker
              label="最近记录数量"
              value={String(s.recentCount)}
              items={["2", "3", "4", "6", "8", "12"].map((id) => [id, id + " 条"])}
              onChange={(n) => setPrefs({ recentCount: +n })}
            />
          </Row>
        )}
        <SwitchRow
          title="减少动态效果"
          help="停用界面转场和流式文字渐显"
          value={s.reducedMotion}
          change={(reducedMotion) => setPrefs({ reducedMotion })}
        />
      </Section>
    </>
  );
}
