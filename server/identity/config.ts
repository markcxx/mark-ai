import { createHash } from "node:crypto";
import { config, revision } from "../db";
import type {
  RegistrationMode,
  RegistrationPolicy,
  RegistrationSettings,
} from "../../shared/registration";

export const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");

export type AccountConfig = {
  secret: string;
  origin: string;
  mode: RegistrationMode;
  administrators: string[];
  verify: boolean;
  ttl: number;
  social: Partial<Record<"github" | "google", { clientId: string; clientSecret: string }>>;
  email?: { host: string; port: number; user: string; pass: string; from: string; secure: boolean };
};
export function registrationMode(site: AccountConfig) {
  return config<AccountConfig["mode"]>("registrationMode", site.mode);
}
export function registrationSettings(site: AccountConfig): RegistrationSettings {
  const saved = config<Partial<RegistrationPolicy>>("registrationOptions", {});
  return {
    revision: revision("registrationMode"),
    mode: registrationMode(site),
    inviteHours: saved.inviteHours ?? site.ttl,
    requireMessage: saved.requireMessage ?? false,
    notifyAdmins: saved.notifyAdmins ?? true,
    emailInvites: saved.emailInvites ?? true,
    mail: !!site.email,
    hasRecipients: site.administrators.length > 0,
  };
}
export function directoryInfo(site: AccountConfig | null) {
  if (!site) return null;
  return {
    mode: registrationMode(site),
    requireMessage: registrationSettings(site).requireMessage,
    providers: Object.keys(site.social),
    mail: !!site.email,
  };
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
