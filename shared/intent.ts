export const tasks = ["simple", "general", "code", "deep", "follow"] as const;
export type Task = (typeof tasks)[number];
export type RoutingDecision = {
  model: string;
  source: "intent" | "fallback" | "fixed";
  auto?: boolean;
  task?: Task; // Saved replies from the earlier task-based picker.
  ms: number;
  web: "off" | "optional" | "before";
};
