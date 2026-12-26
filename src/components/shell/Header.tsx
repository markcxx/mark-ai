import {
  CheckCheck,
  ChevronDown,
  Download,
  Ellipsis,
  Settings,
  Expand,
  Minimize2,
  PanelLeft,
  PanelRight,
  Search,
  Share,
  SquarePen,
} from "lucide-react";
import { SiteNotice } from "./SiteNotice";
import { useMatch } from "@/hooks/useViewport";
import { ThreadItems } from "./Sidebar";
import {
  IconButton,
  Picker,
  KeyHint,
  Menu,
  MenuItem,
  Popover,
  Divider,
  Toggle,
} from "@/components/ui/Controls";
import { activeThread, newThread, useChat } from "@/stores/chat";
import { setPrefs, useSettings } from "@/stores/settings";
import { ui, useView } from "@/stores/ui";

export function MobileMenu() {
  return (
    <IconButton
      className="mobile-only"
      icon={PanelLeft}
      label="展开侧边栏"
      onClick={() => ui.drawer(true)}
    />
  );
}
export function Header() {
  const thread = useChat(activeThread);
  const playing = useChat((s) => !!s.run);
  const compact = useMatch("(max-width:410px)");
  const preferences = useSettings();
  const wide = useSettings((p) => p.wide);
  const panel = useView((s) => s.panel);
  return (
    <header className="topbar">
      <MobileMenu />
      {thread ? (
        <Menu
          align="start"
          trigger={
            <button className="title-button" aria-label={"对话选项，" + thread.title}>
              <span className="truncate">{thread.title}</span>
              <ChevronDown size={14} />
            </button>
          }
        >
          <ThreadItems thread={thread} />
        </Menu>
      ) : (
        <SiteNotice channel="home" />
      )}
      <div className="top-actions">
        {thread && (
          <>
            <button
              className="plain-btn share-btn"
              disabled={playing}
              aria-label="分享对话"
              onClick={() => ui.show({ type: "share" })}
            >
              <Share size={16} />
              <span>分享</span>
            </button>
            <span className="vertical-line desktop-only" />
            <IconButton
              icon={wide ? Minimize2 : Expand}
              size={16}
              className="desktop-only"
              label={wide ? "恢复阅读宽度" : "宽屏阅读"}
              onClick={() => setPrefs({ wide: !wide })}
            />
            <IconButton
              icon={PanelRight}
              active={panel?.type === "outline"}
              label="会话详情"
              onClick={() => ui.panel(panel?.type === "outline" ? null : { type: "outline" })}
            />
            <Menu trigger={<IconButton label="更多对话操作" icon={Ellipsis} size={19} />}>
              <MenuItem
                icon={Search}
                trailing={<KeyHint keys="⌘ F" />}
                onSelect={() => ui.find(true)}
              >
                在对话中查找
              </MenuItem>
              <MenuItem icon={CheckCheck} disabled={playing} onSelect={() => ui.select([])}>
                选择问答
              </MenuItem>
              {compact && (
                <MenuItem
                  icon={Share}
                  disabled={playing}
                  onSelect={() => ui.show({ type: "share" })}
                >
                  分享对话
                </MenuItem>
              )}
              <MenuItem
                icon={Download}
                disabled={playing}
                onSelect={() => ui.show({ type: "export" })}
              >
                导出对话
              </MenuItem>
              <Divider />
              <ThreadItems thread={thread} />
            </Menu>
          </>
        )}
        {!thread && (
          <Popover
            align="end"
            className="home-settings"
            trigger={<IconButton label="自定义首页" icon={Settings} size={17} />}
          >
            <div className="menu-label">首页显示</div>
            <div className="row spread">
              小浣熊
              <Picker
                label="小浣熊位置"
                value={preferences.guidePlacement}
                onChange={(guidePlacement) => setPrefs({ guidePlacement })}
                items={[
                  ["left", "输入框左上"],
                  ["right", "输入框右上"],
                  ["off", "隐藏"],
                ]}
              />
            </div>
            {(
              [
                ["showSuggestions", "快捷提问"],
                ["suggestModels", "常用模型"],
                ["showRecent", "最近记录"],
                ["assistantList", "侧栏助理"],
              ] as const
            ).map(([id, name]) => (
              <div className="row spread" key={id}>
                {name}
                <Toggle
                  label={name}
                  value={preferences[id]}
                  onChange={(v) => setPrefs({ [id]: v })}
                />
              </div>
            ))}
          </Popover>
        )}
        <IconButton className="mobile-only" label="新对话" icon={SquarePen} onClick={newThread} />
      </div>
    </header>
  );
}
