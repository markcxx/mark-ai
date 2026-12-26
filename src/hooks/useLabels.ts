import { useSettings } from "@/stores/settings";
import type { Preferences } from "@/lib/types";

// Localized workspace chrome. Messages and settings forms are
// intentionally kept in their original language.
const translations: Record<string, [string, string]> = {
  首页: ["Home", "首頁"],
  搜索对话: ["Search chats", "搜尋對話"],
  文件库: ["Files", "檔案庫"],
  技能中心: ["Skills", "技能中心"],
  模型排名: ["Model rankings", "模型排名"],
  模型库: ["Models", "模型庫"],
  更多: ["More", "更多"],
  收起: ["Show less", "收起"],
  最近: ["Recent", "最近"],
  助理: ["Assistants", "助理"],
  添加助理: ["Add assistant", "新增助理"],
  自定义侧边栏: ["Customize sidebar", "自訂側邊欄"],
  新对话: ["New chat", "新對話"],
  "提问或创作，输入 / 加载技能，@ 引用文件或助理": [
    "Ask anything. Type / for skills or @ for files and assistants",
    "提問或創作，輸入 / 載入技能，@ 引用檔案或助理",
  ],
  "输入 / 加载技能": ["Type / to use skills", "輸入 / 載入技能"],
  浏览技能: ["Explore skills", "瀏覽技能"],
  快捷提问: ["Quick prompts", "快捷提問"],
  收起常用模型: ["Hide favorite models", "收起常用模型"],
  关闭快捷提问: ["Hide suggestion", "關閉快捷提問"],
  常用: ["Favorites", "常用"],
  技能: ["Skills", "技能"],
  早上好: ["Good morning", "早安"],
  中午好: ["Hello", "午安"],
  下午好: ["Good afternoon", "下午好"],
  晚上好: ["Good evening", "晚上好"],
  你好: ["Hello", "你好"],
  设置: ["Settings", "設定"],
  搜索设置: ["Search settings", "搜尋設定"],
  个人设置: ["Preferences", "個人設定"],
  返回工作台: ["Back to workspace", "返回工作台"],
  个人: ["Personal", "個人"],
  模型与能力: ["Models and capabilities", "模型與能力"],
  账户与安全: ["Account and security", "帳戶與安全"],
  分享链接: ["Shared links", "分享連結"],
  代码与图表: ["Code and charts", "程式碼與圖表"],
  模型偏好: ["Model preferences", "模型偏好"],
  站点管理: ["Site management", "站點管理"],
  系统服务: ["System services", "系統服務"],
  个人资料: ["Profile", "個人資料"],
  外观: ["Appearance", "外觀"],
  对话: ["Chat", "對話"],
  快捷键: ["Keyboard shortcuts", "快速鍵"],
  通知: ["Notifications", "通知"],
  用量统计: ["Usage", "用量統計"],
  模型厂商: ["Model companies", "模型廠商"],
  服务模型: ["Service models", "服務模型"],
  标签管理: ["Labels", "標籤管理"],
  记忆: ["Memory", "記憶"],
  个性化: ["Personalization", "個人化"],
  联网搜索: ["Web search", "網路搜尋"],
  语音朗读: ["Read aloud", "語音朗讀"],
  设备管理: ["Devices", "裝置管理"],
  数据统计: ["Statistics", "資料統計"],
  数据管理: ["Data management", "資料管理"],
  回收站: ["Trash", "回收桶"],
  系统: ["System", "系統"],
  账户安全: ["Account security", "帳戶安全"],
  高级设置: ["Advanced", "進階設定"],
  实验功能: ["Experiments", "實驗功能"],
  "关于 MarkAI": ["About MarkAI", "關於 MarkAI"],
  管理后台: ["Admin console", "管理後台"],
  搜索管理功能: ["Search console", "搜尋管理功能"],
  工作台: ["Workspace", "工作台"],
  模型服务: ["Model services", "模型服務"],
  管理概览: ["Overview", "管理概覽"],
  提供商管理: ["Providers", "供應商管理"],
  模型管理: ["Models", "模型管理"],
  用户管理: ["Users", "使用者管理"],
  审计日志: ["Audit log", "稽核紀錄"],
  站点公告: ["Announcements", "網站公告"],
};
export function resolveLocale(pref: Preferences["uiLocale"], system = navigator.language) {
  if (pref !== "auto") return pref;
  if (/^zh-(TW|HK|MO|Hant)/i.test(system)) return "zh-TW";
  return /^zh/i.test(system) ? "zh-CN" : "en";
}
const labels = {
  "zh-CN": (name: string) => name,
  "zh-TW": (name: string) => translations[name]?.[1] ?? name,
  en: (name: string) => translations[name]?.[0] ?? name,
};
export function useLocale() {
  return useSettings((s) => resolveLocale(s.uiLocale));
}
export function useLabels() {
  return labels[useLocale()];
}
