export const tasks = ["simple", "general", "code", "deep", "follow"] as const;
export type Task = (typeof tasks)[number];
export type Choices = Record<Task, string>;
export type RoutingDecision = {
  model: string;
  source: "intent" | "fallback" | "fixed";
  task?: Task;
  ms: number;
  web: "off" | "optional" | "before";
};
