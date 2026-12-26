export type ResourceType = "devices" | "threads" | "files";
export type ResourceItem = {
  id: string;
  time: number;
  name: string;
  count?: number;
  removed?: boolean;
  size?: number;
  revision?: number;
  output?: boolean;
};
export type MemberResources = {
  cloud?: boolean;
  items: ResourceItem[];
  total: number;
  page: number;
  pages: number;
  bytes?: number;
};
export const resourceLabels: Record<ResourceType, string> = {
  devices: "登录设备",
  threads: "对话",
  files: "文件",
};
