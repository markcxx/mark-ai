import { useState } from "react";
import { Camera } from "lucide-react";
import { portraitIds } from "@/stores/assistants";
import { Popover } from "@/components/ui/Controls";
import { Portrait } from "./Portrait";
import "@/styles/assistant-editor.css";

const faces = [
  "panda",
  "cat_face",
  "penguin",
  "robot",
  "fox",
  "bear",
  "unicorn",
  "rocket",
  "koala",
  "tiger_face",
  "artist_palette",
  "compass",
];
const names = [
  "熊猫",
  "猫咪",
  "企鹅",
  "机器人",
  "狐狸",
  "小熊",
  "独角兽",
  "火箭",
  "考拉",
  "老虎",
  "调色板",
  "指南针",
];

export function AssistantAvatar({
  value,
  change,
}: {
  value: string;
  change: (value: string) => void;
}) {
  const [open, set] = useState(false);
  function option(icon: string, name: string, size: number) {
    return (
      <button
        type="button"
        key={icon}
        aria-pressed={icon === value}
        aria-label={name}
        onClick={() => {
          change(icon);
          set(false);
        }}
      >
        <Portrait icon={icon} size={size} />
      </button>
    );
  }
  return (
    <Popover
      open={open}
      onOpenChange={set}
      className="portrait-pop"
      hint="更换助理头像"
      trigger={
        <button className="profile-image" type="button" aria-label="更换助理头像">
          <Portrait icon={value} size={64} />
          <span>
            <Camera size={14} />
          </span>
        </button>
      }
    >
      <div className="menu-label">模型形象</div>
      <div className="portrait-list">
        {portraitIds.map((icon, i) =>
          option(icon, ["GPT", "Claude", "Gemini", "DeepSeek"][i] + " 形象", 44),
        )}
      </div>
      <div className="menu-label">其他头像</div>
      <div className="portrait-list">{faces.map((icon, i) => option(icon, names[i], 29))}</div>
    </Popover>
  );
}
