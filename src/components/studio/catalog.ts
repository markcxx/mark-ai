import { CodeXml } from "lucide-react";
import {
  Activity,
  Link2,
  AudioLines,
  FlaskConical,
  Globe,
  Tags,
  Bell,
  Boxes,
  Blocks,
  Brain,
  ChartNoAxesColumn,
  CircleUserRound,
  Database,
  FileClock,
  Info,
  Keyboard,
  LayoutDashboard,
  MessageSquareText,
  Monitor,
  Palette,
  ScrollText,
  Server,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { AdminPage, SettingsPage, StudioRoute } from "@/stores/studio";

type Entry = [string, LucideIcon, string];
export const personalPages: Record<SettingsPage, Entry> = {
  personal: ["个人资料", CircleUserRound, "头像 昵称 邮箱 个人介绍 用户名 职业 账户"],
  appearance: ["外观", Palette, "主题 颜色 密度 字号 深色 代码 图表 动画"],
  rendering: ["代码与图表", CodeXml, "代码 配色 Mermaid 流程图 语法高亮 字号 Shiki"],
  conversation: ["对话", MessageSquareText, "发送快捷键 流式 生成 统计 联网搜索 思考 回复 宽屏"],
  personalize: ["个性化", Sparkles, "自定义指令 称呼 语气 语言 助手"],
  shortcuts: ["快捷键", Keyboard, "命令 发送 键盘 操作"],
  notifications: ["通知", Bell, "提醒 免打扰 邮件 声音"],
  security: ["账户安全", ShieldCheck, "登录 密码 设备 邮箱"],
  usage: ["用量统计", ChartNoAxesColumn, "数据统计 tokens 热力图 趋势 活跃度 调用 明细"],
  providers: [
    "模型厂商",
    Brain,
    "模型来源 AI 服务商 提供商 供应商 OpenAI Claude Gemini DeepSeek Anthropic Google",
  ],
  models: ["模型偏好", Boxes, "默认模型 收藏 能力 筛选 默认工具 Auto 联网判断"],
  services: ["服务模型", Settings2, "翻译 标题 摘要 识别 辅助模型"],
  tools: ["技能", Blocks, "插件 连接器 技能 计算器 图表 搜索"],
  voice: ["语音朗读", AudioLines, "语速 音色 试听 音量"],
  memory: ["记忆", Brain, "偏好 记住 习惯 上下文"],
  storage: ["数据管理", Database, "存储 空间 备份 占用 导出 恢复 文件"],
  trash: ["回收站", Trash2, "删除 还原 清空"],
  devices: ["设备管理", Monitor, "登录 浏览器 会话 终端"],
  advanced: ["高级设置", SlidersHorizontal, "布局 侧栏 预览 实验室 重置"],
  shares: ["分享链接", Link2, "公开 只读 对话 管理 撤销"],
  web: ["联网搜索", Globe, "联网 引用 来源检索 时间 图片 站点 排除 白名单 语言 地区"],
  labs: ["实验功能", FlaskConical, "实验室 labs 快速操作"],
  stats: ["数据统计", Activity, "活跃天数 消息 热力图 对话 统计"],
  labels: ["标签管理", Tags, "对话 标签 分组 颜色"],
  about: ["关于 MarkAI", Info, "版本 项目 资源 文档 更新"],
};
export const consolePages: Record<AdminPage, Entry> = {
  overview: ["管理概览", LayoutDashboard, "趋势 工作台 访问量"],
  providers: ["提供商管理", Server, "服务商 接入 连接配置 API 地址 密钥 连通性"],
  facilities: [
    "系统服务",
    Settings2,
    "语音服务 搜索 密钥 翻译 对话标题 朗读 Auto 对话模型 联网判断",
  ],
  catalog: ["模型管理", Boxes, "发布 模型 开放 能力 别名"],
  members: ["用户管理", UsersRound, "角色 账户 权限 状态"],
  events: ["审计日志", ScrollText, "更新 历史 事件 操作"],
  announcement: ["站点公告", FileClock, "消息 通知 运营 公告"],
};
export const personalGroups: [string, SettingsPage[]][] = [
  [
    "个人",
    [
      "personal",
      "appearance",
      "conversation",
      "rendering",
      "personalize",
      "notifications",
      "shortcuts",
    ],
  ],
  ["模型与能力", ["models", "providers", "services", "tools", "web", "voice", "memory"]],
  ["数据管理", ["stats", "usage", "labels", "storage", "trash"]],
  ["账户与安全", ["security", "devices", "shares"]],
  ["系统", ["advanced", "labs", "about"]],
];
export const consoleGroups: [string, AdminPage[]][] = [
  ["管理后台", ["overview"]],
  ["模型服务", ["providers", "catalog", "facilities"]],
  ["站点管理", ["members", "announcement", "events"]],
];
export function titleFor(route: StudioRoute) {
  return route.scope === "admin" ? consolePages[route.page][0] : personalPages[route.page][0];
}
export function groupsFor(scope: StudioRoute["scope"]) {
  return scope === "admin"
    ? consoleGroups.map(([label, pages]) => ({
        label,
        items: pages.map((page) => ({
          route: { scope, page } as StudioRoute,
          entry: consolePages[page],
        })),
      }))
    : personalGroups.map(([label, pages]) => ({
        label,
        items: pages.map((page) => ({
          route: { scope, page } as StudioRoute,
          entry: personalPages[page],
        })),
      }));
}
