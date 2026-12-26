import { emojiPath } from "@/lib/assets";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover } from "./Controls";

const labels: Record<string, string> = {
  fox: "狐狸",
  bear: "小熊",
  panda: "熊猫",
  tiger_face: "小老虎",
  unicorn: "独角兽",
  penguin: "企鹅",
  robot: "机器人",
  cat_face: "小猫",
  koala: "考拉",
  sun_with_face: "太阳",
  initials: "姓名首字母",
  bar_chart: "柱状图",
  memo: "笔记",
  japanese_castle: "城堡",
  laptop: "电脑",
  magnifying_glass_tilted_left: "搜索",
  books: "图书",
  tomato: "番茄",
  abacus: "算盘",
  puzzle_piece: "拼图",
  green_book: "绿皮书",
  camera: "相机",
  triangular_ruler: "三角尺",
  calendar: "日历",
  speech_balloon: "对话",
  light_bulb: "灯泡",
  bicycle: "自行车",
  hot_beverage: "咖啡",
  open_book: "书本",
  desktop_computer: "显示器",
  graduation_cap: "学士帽",
  compass: "指南针",
  camping: "露营",
  rocket: "火箭",
  artist_palette: "调色板",
  world_map: "世界地图",
  brain: "大脑",
  sparkles: "星光",
  wrench: "扳手",
  file_folder: "文件夹",
  card_file_box: "文件盒",
  money_bag: "钱袋",
  gear: "齿轮",
  framed_picture: "风景画",
  page_with_curl: "文稿",
  page_facing_up: "文件",
  chart_increasing: "趋势图",
  keyboard: "键盘",
  globe_with_meridians: "地球",
};
export const avatars = [
  "fox",
  "cat_face",
  "panda",
  "penguin",
  "koala",
  "robot",
  "unicorn",
  "bear",
  "tiger_face",
  "sun_with_face",
  "initials",
];

export function EmojiPicker({
  label,
  value,
  items,
  change,
}: {
  label: string;
  value: string;
  items: string[];
  change: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const icon = (key: string, size = 24) =>
    key === "initials" ? (
      <span className="initials-icon">Aa</span>
    ) : (
      <img src={emojiPath(key)} alt="" width={size} height={size} />
    );
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      side="bottom"
      align="start"
      className="emoji-pop"
      trigger={
        <button type="button" className="plain-btn emoji-select" aria-label={label}>
          {items.includes(value) && icon(value, 25)}
          <ChevronDown size={13} />
        </button>
      }
    >
      <div className="menu-label">{label}</div>
      <div className="emoji-grid">
        {items.map((item) => (
          <button
            type="button"
            key={item}
            aria-label={labels[item]}
            aria-pressed={value === item}
            onClick={() => {
              change(item);
              setOpen(false);
            }}
          >
            {icon(item)}
          </button>
        ))}
      </div>
    </Popover>
  );
}
