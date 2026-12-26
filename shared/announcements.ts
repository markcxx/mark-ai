export const channels = {
  inbox: "成员收件箱",
  home: "工作台首页",
  login: "登录页",
  register: "注册与申请页",
};
export const destinations = {
  none: "不附加链接",
  tools: "技能中心",
  files: "文件库",
  models: "模型库",
  rankings: "模型排行",
  usage: "用量统计",
  custom: "自定义链接",
};
export type Destination = keyof typeof destinations;
export type Channel = keyof typeof channels;
export type Announcement = {
  id: string;
  title: string;
  body: string;
  channel: Channel;
  closable: boolean;
  destination: Destination;
  url?: string;
  action?: string;
  published: boolean;
  time: number;
};
export function allowedLink(value: string) {
  if (!value || /[\\\s\p{Cc}]/u.test(value)) return false;
  if (/^mailto:[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  if (!URL.canParse(value)) return false;
  const parsed = new URL(value);
  return parsed.protocol === "https:" && !parsed.username && !parsed.password;
}
export function postLink(post: Partial<Announcement>) {
  const { destination, url, action } = post;
  if (!destination || destination === "none") return;
  if (destination === "custom")
    return url && allowedLink(url) && action?.trim() ? { url, label: action } : undefined;
  return {
    url: destination === "usage" ? "/settings/usage" : "/" + destination,
    label: destinations[destination],
  };
}
