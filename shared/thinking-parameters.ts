export const thinkingParameters = [
  "auto",
  "reasoning_effort",
  "enable_thinking",
  "thinking",
  "omit",
] as const;
export type ThinkingParameter = (typeof thinkingParameters)[number];
