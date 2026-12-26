import { useRuntime, requireAccount } from "@/stores/runtime";
import { logout } from "@/lib/session";
import { LogIn, LogOut } from "lucide-react";
import { useLabels } from "@/hooks/useLabels";
import { openAdmin, openSettings } from "@/stores/studio";
import { useState } from "react";
import {
  ArrowUpRight,
  ChartNoAxesColumn,
  ChevronRight,
  CircleHelp,
  CirclePlay,
  Database,
  Info,
  Keyboard,
  Monitor,
  Moon,
  PanelLeftDashed,
  PenLine,
  Settings,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Avatar } from "@/components/ui/Identity";
import { KeyHint, Menu, MenuItem, IconButton, Popover, Divider } from "@/components/ui/Controls";
import { useSettings, setPrefs } from "@/stores/settings";
import { useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import type { Modal } from "@/lib/types";

const themes = [
  ["light", "浅色", Sun],
  ["dark", "深色", Moon],
  ["system", "跟随系统", Monitor],
] as const;
export function ThemeMenu() {
  const value = useSettings((p) => p.theme);
  const [, label, Icon] = themes.find(([id]) => id === value)!;
  return (
    <Menu
      side="top"
      align="end"
      className="theme-switch-menu"
      trigger={<IconButton label={"切换主题 · " + label} icon={Icon} size={17} />}
    >
      <div className="menu-label">主题模式</div>
      {themes.map(([id, name, icon]) => (
        <MenuItem
          key={id}
          checked={id === value}
          icon={icon}
          onSelect={() => setPrefs({ theme: id })}
        >
          {name}
        </MenuItem>
      ))}
    </Menu>
  );
}

function Activity({ onClick }: { onClick: () => void }) {
  const threads = useChat((s) => s.threads);
  const [today] = useState(() => new Date().setHours(0, 0, 0, 0));
  const series = Array.from({ length: 7 }, () => 0);
  for (const t of threads)
    for (const turn of t.turns) {
      const index = 6 + Math.floor((turn.time - today) / 86400000);
      if (index >= 0 && index < 7) series[index]++;
    }
  const max = Math.max(...series, 1);
  return (
    <button className="account-stats" onClick={onClick}>
      <ChartNoAxesColumn size={16} />
      <span>近 7 天用量</span>
      <span className="activity-sparkline" aria-hidden>
        {series.map((v, i) => (
          <i key={i} style={{ height: 3 + (v / max) * 13 + "px", opacity: v ? 0.75 : 0.25 }} />
        ))}
      </span>
      <span className="caption">{series.reduce((sum, v) => sum + v, 0)} 组问答</span>
      <ChevronRight size={14} />
    </button>
  );
}

export function Account({ small }: { small: boolean }) {
  const [open, setOpen] = useState(false);
  const user = useSettings((p) => p.userName);
  const { actor, local, admin, directory } = useRuntime();
  const handle = useSettings((p) => p.userHandle);
  const show = (modal: Modal) => {
    setOpen(false);
    ui.show(modal);
  };
  if (!actor)
    return (
      <button className="workspace-identity" aria-label="登录" onClick={requireAccount}>
        <LogIn size={17} />
        {!small && <b>登录</b>}
      </button>
    );
  return (
    <Popover
      className="account-panel"
      align="start"
      side={small ? "right" : "bottom"}
      offset={6}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button className="workspace-identity" aria-label="账户菜单">
          <Avatar size={24} />
          {!small && <b className="truncate latin">{user}</b>}
        </button>
      }
    >
      <div className="account-profile">
        <button className="row" aria-label="编辑个人资料" onClick={() => openSettings("personal")}>
          <Avatar size={42} />
          <span className="flex-one">
            <span className="account-name">
              <strong className="truncate latin">{user}</strong>
            </span>
            <span className="caption truncate">
              {handle ? "@" + handle : actor.email || "个人资料"}
            </span>
          </span>
          <PenLine size={14} className="edit-profile-icon" />
        </button>
        <ThemeMenu />
      </div>
      <Divider />
      <Activity onClick={() => openSettings("usage")} />
      <Divider />
      <button className="menu-item" onClick={() => openSettings()}>
        <Settings size={16} />
        <span className="flex-one">应用设置</span>
        <KeyHint keys="⌘ ," />
      </button>
      <button className="menu-item" onClick={() => show({ type: "customize" })}>
        <PanelLeftDashed size={16} />
        <span className="flex-one">自定义侧边栏</span>
      </button>
      <button className="menu-item" onClick={() => openSettings("storage")}>
        <Database size={16} />
        <span className="flex-one">数据管理</span>
      </button>
      <Divider />
      {admin && (
        <button className="menu-item" onClick={() => openAdmin()}>
          <ShieldCheck size={16} />
          <span className="flex-one">管理后台</span>
          <ArrowUpRight size={14} />
        </button>
      )}
      <button className="menu-item" onClick={() => openSettings("shortcuts")}>
        <Keyboard size={16} />
        <span className="flex-one">快捷键</span>
        <KeyHint keys="⌘ /" />
      </button>
      <button className="menu-item" onClick={() => openSettings("about")}>
        <Info size={16} />
        <span className="flex-one">关于 MarkAI</span>
      </button>
      {local && directory && (
        <>
          <Divider />
          <button
            className="menu-item"
            onClick={() => {
              setOpen(false);
              useRuntime.setState({ auth: "login" });
            }}
          >
            <LogIn size={16} />
            登录站点账号
          </button>
        </>
      )}
      {!local && (
        <>
          <Divider />
          <button
            className="menu-item"
            onClick={() => {
              setOpen(false);
              void logout();
            }}
          >
            <LogOut size={16} />
            退出登录
          </button>
        </>
      )}
    </Popover>
  );
}

export function SidebarFooter() {
  const label = useLabels();
  return (
    <footer className="sidebar-footer">
      <Menu
        side="top"
        align="start"
        trigger={<IconButton icon={CircleHelp} size={17} label="帮助与示例" />}
      >
        <MenuItem icon={CirclePlay} onSelect={() => ui.show({ type: "examples" })}>
          快捷提问
        </MenuItem>
        <MenuItem
          icon={Keyboard}
          trailing={<KeyHint keys="⌘ /" />}
          onSelect={() => openSettings("shortcuts")}
        >
          快捷键
        </MenuItem>
        <Divider />
        <MenuItem icon={PanelLeftDashed} onSelect={() => ui.show({ type: "customize" })}>
          自定义侧边栏
        </MenuItem>
        <MenuItem
          icon={Info}
          trailing={<ArrowUpRight size={13} />}
          onSelect={() => openSettings("about")}
        >
          关于 MarkAI
        </MenuItem>
      </Menu>
      <IconButton icon={Settings} label={label("设置")} size={17} onClick={() => openSettings()} />
      <div className="flex-one" />
      <ThemeMenu />
    </footer>
  );
}
