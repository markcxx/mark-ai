import { useRemote } from "@/hooks/useRemote";
import { api, type Actor } from "@/lib/api";
export type Member = Omit<Actor, "enabled" | "email" | "created"> & {
  enabled: boolean;
  email: string;
};
export const roles = { owner: "所有者", admin: "管理员", member: "成员" };
export function useMembers() {
  const list = useRemote<Actor[]>("admin/users");
  const members = list.data?.map((m) => ({ ...m, email: m.email || "", enabled: !!m.enabled }));
  return { ...list, members };
}
export function saveMember(item: Member, password?: string) {
  return api("admin/users", "PUT", { ...item, password: password || undefined });
}
