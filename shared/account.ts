export type Actor = {
  id: string;
  age?: number | null;
  profileCompleted?: boolean;
  username?: string;
  avatar?: string;
  name: string;
  email: string | null;
  role: "owner" | "admin" | "member";
  enabled: number;
  created: number;
  seen: number;
};
