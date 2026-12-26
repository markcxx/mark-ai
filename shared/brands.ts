const brands: [RegExp, string, string, string?][] = [
  [/gpt|openai|^o[134]/i, "OpenAI", "openai"],
  [/gemini|gemma/i, "Google", "gemini-color"],
  [/claude|anthropic/i, "Anthropic", "claude", "#d97757"],
  [/deepseek/i, "DeepSeek", "deepseek", "#4d6bfe"],
  [/qwen|bailian|wan[0-9]/i, "阿里云百炼", "qwen", "#6553ed"],
  [/kimi|moonshot/i, "Kimi", "moonshot"],
  [/doubao|volcengine/i, "豆包", "doubao-color"],
  [/glm|zhipu/i, "智谱 AI", "zhipu", "#3169ed"],
  [/minimax/i, "MiniMax", "minimax", "#eb4059"],
  [/grok|bohe/i, "xAI", "xai"],
  [/mimo/i, "小米 MiMo", "xiaomimimo"],
];
export function identity(id: string) {
  const [, family, logo, color] = brands.find(([match]) => match.test(id)) ?? [
    null,
    "自定义",
    "custom",
    undefined,
  ];
  return { family, logo, color };
}
