import type { ToolId } from "@/lib/types";

export const skillOptions: Record<ToolId, [string, string[], string]> = {
  calculator: [
    "小数位数",
    ["自动", "2 位", "4 位", "6 位"],
    "本地处理表达式、数值列表和单位换算。",
  ],
  chart: ["默认图表", ["折线图", "柱状图", "数据表"], "从用户消息和所附数据中提取图表所需的字段。"],
  web: ["来源偏好", ["综合", "官方优先", "学术优先"], "将查询词发给搜索服务，按需读取公开网页。"],
  draw: ["构图偏好", ["自动", "插画", "摄影", "扁平"], "发送当前描述和可选的参考图给图片模型。"],
  writing: ["写作风格", ["自然", "简明", "正式"], "根据选中的内容或当前对话进行文字编辑。"],
  translate: [
    "翻译风格",
    ["忠实原文", "自然地道", "学术"],
    "对话内翻译使用当前模型，菜单翻译使用服务模型。",
  ],
  mindmap: ["分支密度", ["自动", "精简", "详细"], "以 Markdown 层级组织内容，在本地渲染思维导图。"],
  diagram: ["布局方向", ["自动", "水平", "垂直"], "模型返回 Mermaid 代码，浏览器负责绘制图表。"],
  canvas: ["默认视图", ["预览", "源码"], "HTML 单文件在独立沙箱渲染，禁止外部连接。"],
};
export const skillColors: Record<ToolId, string> = {
  calculator: "orange",
  chart: "indigo",
  web: "blue",
  draw: "rose",
  writing: "amber",
  translate: "cyan",
  mindmap: "emerald",
  diagram: "violet",
  canvas: "blue",
};
export function skillInstruction(key: ToolId, style?: string, note?: string) {
  const [label, values] = skillOptions[key];
  const value = style && values.includes(style) ? style : values[0];
  const extra =
    key === "diagram" && value !== "自动"
      ? "流程图首行使用 flowchart " + (value === "水平" ? "LR" : "TD") + "。"
      : "";
  return [
    value !== "自动" && key !== "canvas" && label + "偏好为「" + value + "」。",
    extra,
    note?.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}
