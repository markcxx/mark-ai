import type { SettingsPage, StudioRoute } from "@/stores/studio";
import type { groupsFor } from "./catalog";

export const parameterFields = [
  "生成参数",
  "采样预设",
  "温度",
  "核采样（Top P）",
  "最大输出长度",
  "推理强度预算",
  "响应格式",
  "随机种子",
  "默认系统指令",
  "流式响应",
  "频率惩罚",
  "存在惩罚",
  "上下文管理",
  "限制历史消息轮数",
  "自动压缩上下文",
];
export const toolFields: Record<string, string> = {
  小数位数: "calculator",
  默认图表: "chart",
  写作风格: "writing",
  翻译风格: "translate",
  来源偏好: "web",
  构图偏好: "draw",
  分支密度: "mindmap",
  布局方向: "diagram",
  默认视图: "canvas",
};
// Labels refer to visible rows. Aliases are deliberately kept out of the UI.
const aliases: Record<string, string> = {
  全名: "显示名称 真实姓名 个人资料",
  自我介绍: "个人介绍 个人简介",
  主题模式: "深色 浅色 黑暗 跟随系统 夜间 dark light theme",
  主题色: "强调色 主色调 配色 颜色",
  界面字体: "文字 字形 回退字体",
  聊天字号: "字体大小 字体尺寸 放大 font size",
  等宽字体: "代码字体 mono",
  界面密度: "间距 紧凑 宽松",
  界面语言: "中文 language english",
  划词工具栏: "引用 选中 选区 复制 追问 浮动菜单",
  静默时间: "免打扰",
  温度: "temperature 随机性",
  "核采样（Top P）": "top_p topp",
  最大输出长度: "token 字数 长度限制",
  限制历史消息轮数: "保留最近对话 轮数",
  自动压缩上下文: "压缩比例",
  代码高亮主题: "代码样式 syntax highlight",
  可用模型: "收藏模型 星标",
  翻译模型: "辅助 翻译服务",
  识别图片文字: "ocr 图片识别",
  语音合成: "TTS",
  语音识别: "STT ASR",
  默认图表: "数据可视化 柱状图 折线图",
  小数位数: "计算器",
  默认视图: "网页预览 html 源码",
  长对话提问索引: "小地图 目录 跳转 定位 迷你地图 minimap",
  布局方向: "流程图",
  流程图主题: "Mermaid 主题 配色 时序图",
  图表配色: "ECharts 主题 色板",
  排除站点: "域名 黑名单 屏蔽",
  搜索图片: "画廊 搜图",
  发送快捷键: "换行 回车 enter 发送键",
  长文本转为附件: "粘贴 字数",
  侧边栏布局: "侧栏 导航栏 自定义",
  新对话显示最近记录: "首页历史 数量",
  中性色: "背景 灰色",
  显示语音输入: "麦克风",
  以浅色查看文档: "文件预览",
};
const fields: Partial<Record<SettingsPage, string[]>> = {
  personal: [
    "头像",
    "全名",
    "用户名",
    "自我介绍",
    "所在团队",
    "所在时区",
    "个人主页",
    "兴趣领域",
    "登录邮箱",
    "用户 ID",
    "账户安全",
  ],
  appearance: [
    "主题预设",
    "主题模式",
    "界面语言",
    "动画效果",
    "界面密度",
    "主题色",
    "中性色",
    "界面圆角",
    "背景质感",
    "消息样式",
    "内容阅读宽度",
    "以浅色查看文档",
    "界面字体",
    "等宽字体",
    "聊天字号",
    "字体抗锯齿",
    "侧边栏布局",
    "侧边栏助理",
    "小浣熊位置",
    "常用模型",
    "显示快捷提问",
    "新对话显示最近记录",
    "减少动态效果",
  ],
  conversation: [
    "回复语言",
    "自动生成标题",
    "渲染数学公式",
    "思考过程展示",
    "自动跟随回复",
    "长对话提问索引",
    "工具执行过程",
    "显示工具耗时",
    "显示图片预览",
    "默认思考方式",
    "新对话默认联网",
    "推荐追问",
    "输入补全",
    "划词工具栏",
    "发送快捷键",
    "生成中发送新消息",
    "长文本转为附件",
    "自动保存输入草稿",
    "显示语音输入",
    "宽屏阅读",
    "显示模型图标",
    "显示消息时间",
    "显示外部链接图标",
    "显示消息用量",
    "消息操作栏",
    "快捷操作按钮",
    "上下文预警阈值",
    "流式输出速度",
    "文字过渡",
    "代码与图表",
  ],
  rendering: [
    "代码高亮主题",
    "代码字号",
    "代码自动折叠",
    "显示代码行号",
    "在代码块底部显示复制按钮",
    "代码自动换行",
    "流程图",
    "流程图主题",
    "图表配色",
  ],
  personalize: [
    "称呼",
    "职业或角色",
    "偏好的回复语言",
    "回复风格",
    "回答结构偏好",
    "Emoji 使用风格",
    "自定义指令",
  ],
  security: ["登录方式", "登录邮箱", "登录密码", "账号与访问", "登录设备", "公开分享"],
  notifications: [
    "回复完成提醒",
    "需要确认的操作",
    "回复中断提醒",
    "桌面推送通知",
    "最短耗时阈值",
    "提示音",
    "定时免打扰",
    "站点公告",
  ],
  models: [
    "默认模型",
    "智能路由策略",
    "默认思考方式",
    "服务模型",
    "默认技能",
    "可用模型",
    ...parameterFields,
  ],
  services: [
    "对话标题",
    "翻译模型",
    "推荐追问",
    "上下文压缩",
    "图片理解",
    "图片生成",
    "语音朗读",
    "系统服务",
  ],
  tools: [...Object.keys(toolFields), "执行前确认", "执行超时上限", "技能使用说明"],
  web: [
    "新对话默认联网",
    "搜索方式",
    "搜索语言",
    "优先地区",
    "时间范围",
    "最多保留来源",
    "深度抓取正文",
    "引用样式",
    "搜索图片",
    "悬停预览来源",
    "自动打开来源面板",
    "优先站点",
    "排除站点",
  ],
  voice: [
    "朗读预览",
    "语音引擎",
    "自动朗读新回复",
    "语种筛选",
    "语速",
    "音调",
    "音量",
    "跳过代码块",
  ],
  devices: ["当前设备", "登录有效期", "其他登录设备"],
  shares: ["已分享的对话"],
  shortcuts: ["启用全局快捷键", "快捷键偏好", "全局搜索", "发送消息", "输入与引用", "文件与导航"],
  memory: [
    "偏好记忆",
    "使用记忆",
    "记忆建议",
    "跨助理共享",
    "引用范围",
    "已保存的记忆",
    "清空记忆",
  ],
  stats: ["过去一年活跃度", "模型使用率", "助理使用率", "话题内容量"],
  advanced: [
    "工作台布局",
    "收起侧边栏",
    "文件预览",
    "自动调整预览宽度",
    "默认文件缩放",
    "工作台服务",
    "显示性能延迟指标",
    "工具与诊断",
  ],
  labels: ["话题标签", "自动匹配标签"],
  labs: [
    "划词就地追问",
    "自动预览生成文件",
    "多模型并排对比",
    "代码分屏预览",
    "增强版命令面板",
    "显示工具标识",
  ],
  storage: ["文件库", "已删除对话", "导出全部对话", "导入导出配置", "清空草稿", "重置偏好设置"],
  trash: ["自动清理周期", "最近删除的话题"],
};

export type SearchHit = {
  route: StudioRoute;
  name: string;
  section: string;
  icon: ReturnType<typeof groupsFor>[number]["items"][number]["entry"][1];
  score: number;
};
export function searchDirectory(groups: ReturnType<typeof groupsFor>, query: string) {
  const lower = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!lower) return [];
  const words = lower.split(" ");
  const hits: SearchHit[] = [];
  for (const { label, items } of groups)
    for (const {
      route,
      entry: [page, icon, keywords],
    } of items) {
      const pageTitle = page.toLowerCase();
      const includes = (haystack: string) =>
        words.every((word) => haystack.toLowerCase().includes(word));
      if (includes(page + keywords))
        hits.push({
          route,
          name: page,
          section: label,
          icon,
          score: pageTitle === lower ? 0 : pageTitle.includes(lower) ? 2 : 6,
        });
      if (route.scope !== "settings") continue;
      for (const name of fields[route.page] ?? []) {
        const title = name.toLowerCase();
        const alt = aliases[name] ?? "";
        if (
          !includes(title + alt) &&
          !(
            includes(page + name + alt) &&
            words.some((w) => (title + alt).toLowerCase().includes(w))
          )
        )
          continue;
        hits.push({
          route: { ...route, target: name },
          name,
          section: page,
          icon,
          score: title === lower ? 1 : title.startsWith(lower) ? 3 : title.includes(lower) ? 4 : 5,
        });
      }
    }
  return hits.sort((a, b) => a.score - b.score);
}
