import type { Block, Source, Step } from "../src/lib/types";
export type ChatEvent =
  | { type: "route"; decision: import("./intent").RoutingDecision }
  | { type: "content" | "reasoning"; text: string }
  | { type: "step"; step: Step; done: boolean }
  | { type: "sources"; sources: Source[] }
  | { type: "block"; block: Block }
  | { type: "usage"; input: number; output: number }
  | { type: "done"; duration: number }
  | { type: "error"; message: string };
export type Dispatch = (e: ChatEvent) => void;
