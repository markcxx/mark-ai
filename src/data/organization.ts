import type { Thread } from "@/lib/types";

export interface ThreadLabel {
  id: string;
  name: string;
  color: string;
  threads: string[];
}
export const labelColors = [
  "#cb5151",
  "#d67d37",
  "#c69b37",
  "#329566",
  "#358d9d",
  "#4876cf",
  "#7962c9",
  "#bb5799",
  "#717783",
];
export type DiscardedThread = { thread: Thread; removed: number };
