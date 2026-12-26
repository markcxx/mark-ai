import { config } from "../db";

export type AccountConfig = {
  secret: string;
  origin: string;
  mode: "open" | "closed" | "waitlist";
  administrators: string[];
  verify: boolean;
  ttl: number;
  social: Partial<Record<"github" | "google", { clientId: string; clientSecret: string }>>;
  email?: { host: string; port: number; user: string; pass: string; from: string; secure: boolean };
};
export function registrationMode(site: AccountConfig) {
  return config<AccountConfig["mode"]>("registrationMode", site.mode);
}
export function directoryInfo(site: AccountConfig | null) {
  if (!site) return null;
  return { mode: registrationMode(site), providers: Object.keys(site.social), mail: !!site.email };
}
export function roleFor(
  site: AccountConfig,
  user: { email: string; role?: string | null; emailVerified: boolean },
) {
  if (site.administrators.includes(user.email.trim().toLowerCase())) return "owner" as const;
  return user.emailVerified && user.role === "admin" ? ("admin" as const) : ("member" as const);
}
export function restricted(user: { banned?: boolean | null; banExpires?: Date | null }) {
  return !!user.banned && (!user.banExpires || user.banExpires.getTime() > Date.now());
}
