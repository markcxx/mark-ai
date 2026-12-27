import type { ChatRequest } from "./validation";

type Request = Pick<
  ChatRequest,
  "tools" | "continuation" | "searchMode" | "prompt" | "searchQuery"
>;

const optOut =
  /(?:不(?:要|用|许|必|需要)?|无需|禁止|别)(?:再|去|使用|进行|调用|开启)?\s*(?:联网|上网|搜索|查网|检索|查资料)|仅(?:用|根据|依据)(?:下文|给定|附件|原文)|\b(?:without (?:the )?(?:web|internet|browsing|search)|do(?:n't| not) (?:browse|search|look up)|no (?:web|internet) (?:search|access))\b/i;
const external =
  /https?:\/\/|^(?:请|请你|帮我|麻烦|去|请帮我)?(?:联网)?(?:搜索|检索)(?!引擎|功能|框|工具|算法|结果)|(?:上网查|联网(?:查|搜|检索|核实)|搜索一下|搜一下|搜一搜|查一下|查一查|检索一下|搜索[：: ]|全网搜)|(?:提供|给出|标注|附上|查找|核实|核对|查证|引用).{0,12}(?:出处|来源|资料|文献|网页|链接|报道|官网)|\b(?:search (?:for|the web)|look up|browse|verify online|cite sources|find sources)\b/i;
const current =
  /最新|近期|最近|今[日天年]|刚刚|昨天|明天|本周|本月|实时|现价|当前版本|现在的|天气|气温|新闻|热搜|赛果|汇率|股价|行情|票价|时刻表|营业时间|官网地址|发布了(?:吗|什么)|\b(?:latest|today|yesterday|tomorrow|news|weather|current(?:ly)?|live price|up.to.date|release date)\b/i;
const transform =
  /^(?:请|帮我|请帮我)?(?:翻译|润色|改写|校对|总结(?:这|下|以上)|translate\b|rewrite\b|proofread\b)/i;
const local =
  /(?:mark[\s-]*ai|本站|本平台|这个平台|当前平台|这个网站|本网站|当前网站|本应用)(?:[\s,，]*(?:是什么|是个|是啥|是怎样|怎么|如何|能|可以|提供|的|有|支持|属于|跟|吗|[?？。!！]|$))|^(?:你好[呀啊吗]?|嗨|哈[喽啰]|早上好|下午好|晚上好|谢谢(?:你)?|在吗|再见|hi|hello|hey|thanks?|ok)[\s!！?？。,.，~～]*$|你(?:是(?:谁|什么|哪)|叫(?:什么|啥)|能(?:干|做)|会什么|有(?:什么|哪些)功能)|介绍(?:一下)?你自己|who are you|what can you do/i;
const selfContained =
  /(?:翻译|润色|改写|重写|校对|扩写|缩写|总结(?:一下)?(?:这|下|附件|以上)|提取(?:下|这)|写(?:封|首|篇|一[段封个篇首])|编写|续写|讲(?:个|一个)故事|帮我写|代码报错|修复(?:这|以下)|算一下|计算|单位换算)|^[\s\d.,+\-*/%=^()×÷？?]+$|^(?:translate|rewrite|proofread|summarize|write|calculate|refactor|debug)\b/i;

// Explicit choices override the classifier. Keyword rules below are only
// consulted when no intent is available.
export function searchSetting(input: Request) {
  if (!input.tools.includes("web") || input.continuation) return "off";
  const query = freshQuestion(input.prompt);
  if (!query || !searchText(input) || optOut.test(query)) return "off";
  return input.searchMode === "always" ? "before" : "auto";
}

export function planSearch(input: Request, nativeTools: boolean, needsWeb?: boolean) {
  const setting = searchSetting(input);
  if (setting !== "auto") return setting;
  if (needsWeb !== undefined) return needsWeb ? (nativeTools ? "optional" : "before") : "off";
  const query = searchText(input);
  const requested = external.test(query);
  if (!requested && transform.test(query)) return "off";
  const fresh = current.test(query);
  if (!requested && !fresh && (local.test(query) || selfContained.test(query))) return "off";
  // Models with function calling choose their own query after reading the question.
  // A model without tools needs retrieval up front only for an actual web question.
  if (nativeTools) return "optional";
  return requested || fresh ? "before" : "off";
}

export function freshQuestion(prompt: string) {
  return prompt.replace(/^引用内容\n(?:> [^\n]*\n\n?)+/, "").trim();
}
export function searchText(input: Request) {
  return (input.searchQuery ?? freshQuestion(input.prompt)).trim().slice(0, 450);
}
