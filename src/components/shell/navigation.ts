import { Blocks, Boxes, LibraryBig, Search, House, type LucideIcon } from "lucide-react";
import { goHome } from "@/stores/chat";
import { ui } from "@/stores/ui";
import type { NavId, ToolId, Thread } from "@/lib/types";

export const navItems: Record<
  NavId,
  { name: string; icon: LucideIcon; action: () => void; keys?: string }
> = {
  new: { name: "首页", icon: House, action: goHome, keys: "⇧ ⌘ O" },
  search: {
    name: "搜索对话",
    icon: Search,
    action: () => ui.show({ type: "search" }),
    keys: "⌘ K",
  },
  files: { name: "文件库", icon: LibraryBig, action: () => ui.navigate("files") },
  tools: { name: "技能中心", icon: Blocks, action: () => ui.navigate("tools") },
  models: { name: "模型库", icon: Boxes, action: () => ui.navigate("models") },
};

const topicIcons: Record<ToolId, string> = {
  calculator: "abacus",
  chart: "bar_chart",
  diagram: "puzzle_piece",
  canvas: "desktop_computer",
  mindmap: "brain",
  web: "magnifying_glass_tilted_left",
  draw: "artist_palette",
  writing: "memo",
  translate: "books",
};
export const customIcons = [
  ...new Set([
    ...Object.values(topicIcons),
    "light_bulb",
    "bicycle",
    "hot_beverage",
    "open_book",
    "graduation_cap",
    "laptop",
    "camera",
    "speech_balloon",
    "calendar",
    "compass",
    "camping",
    "rocket",
    "artist_palette",
    "world_map",
    "brain",
    "sparkles",
    "wrench",
    "file_folder",
    "card_file_box",
    "money_bag",
    "gear",
    "framed_picture",
    "page_with_curl",
    "page_facing_up",
    "chart_increasing",
    "keyboard",
    "globe_with_meridians",
  ]),
];
export function topicIcon(thread: Thread) {
  const first = thread.turns[0];
  const skill = first?.replies[first.current]?.skills?.[0];
  return (
    thread.emoji ??
    ((skill && topicIcons[skill]) || (first?.files.length ? "page_facing_up" : "speech_balloon"))
  );
}
