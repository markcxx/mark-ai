import { emojiPath } from "@/lib/assets";
const images: Record<string, string> = {
  jade: "gpt",
  amber: "claude",
  lilac: "gemini",
  ocean: "deepseek",
};

export function Portrait({ icon, size = 24 }: { icon: string; size?: number }) {
  const style = { width: size, height: size, borderRadius: Math.round(size * 0.235) };
  const path = images[icon] ? "/media/agents/" + images[icon] + ".webp" : emojiPath(icon);
  return <img className="character-face" style={style} src={path} alt="" />;
}
