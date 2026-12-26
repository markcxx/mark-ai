import { useRemote } from "@/hooks/useRemote";
export type AdminEvent = { action: string; description: string; time: number; operator: string };
export const useEvents = () => useRemote<AdminEvent[]>("admin/audit");
