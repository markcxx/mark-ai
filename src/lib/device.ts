import { Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
export function deviceInfo(agent: string) {
  const os = /Android|iPhone|iPad|Macintosh|Windows|Linux/i.exec(agent)?.[0] || "电脑";
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : "浏览器";
  return {
    name: browser + " · " + os.replace("Macintosh", "macOS"),
    icon:
      os === "iPad"
        ? Tablet
        : /Android|iPhone/.test(os)
          ? Smartphone
          : os === "Macintosh"
            ? Laptop
            : Monitor,
  };
}
