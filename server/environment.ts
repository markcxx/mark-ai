import type { AccountConfig } from "./identity/config";
import type { R2Config } from "./storage/r2";
type Env = Readonly<Record<string, string | undefined>>;
export function accountSettings(values: Env): AccountConfig {
  const read = (key: string) => (values[key] || "").trim();
  const list = (key: string) =>
    read(key)
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const opts: AccountConfig = {
    secret: read("AUTH_SECRET"),
    origin: read("MARKAI_ORIGIN") || read("APP_URL") || read("NEXT_PUBLIC_APP_URL"),
    // An old deployment's open-registration flag must never silently reopen the site.
    mode: read("AUTH_REGISTRATION_MODE") === "closed" ? "closed" : "waitlist",
    administrators: list("AUTH_ADMIN_EMAILS"),
    verify: /^(1|true|yes|on)$/i.test(
      read("EMAIL_VERIFICATION_ENABLED") || read("AUTH_EMAIL_VERIFICATION"),
    ),
    social: {},
    ttl: Math.min(
      30 * 24,
      Math.max(1, Math.floor(Number(read("WAITLIST_INVITE_TTL_HOURS")) || 72)),
    ),
  };
  if (!read("DATABASE_URL") || !opts.secret || !opts.origin)
    throw Error("请设置 DATABASE_URL、AUTH_SECRET 和 APP_URL");
  const url = new URL(opts.origin);
  if (
    url.username ||
    url.password ||
    !["https:", "http:"].includes(url.protocol) ||
    (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  )
    throw Error("请检查 APP_URL，线上站点必须使用 HTTPS");
  opts.origin = url.origin;
  for (const provider of ["google", "github"] as const) {
    const prefix = "AUTH_" + provider.toUpperCase();
    const clientId = read(prefix + "_ID"),
      clientSecret = read(prefix + "_SECRET");
    if (list("AUTH_SSO_PROVIDERS").includes(provider) && clientId && clientSecret)
      opts.social[provider] = { clientId, clientSecret };
  }
  const host = read("SMTP_HOST"),
    port = Number(read("SMTP_PORT_SSL") || read("SMTP_PORT")) || 465;
  const user = read("SMTP_USERNAME") || read("SMTP_USER"),
    pass = read("SMTP_PASSWORD") || read("SMTP_PASS");
  if (host && user && pass)
    opts.email = {
      host,
      port,
      user,
      pass,
      from: read("SMTP_FROM_EMAIL") || read("SMTP_FROM") || user,
      secure: port === 465 || read("SMTP_SECURE") === "true",
    };

  return opts;
}
export function storageSettings(values: Env): R2Config {
  const read = (key: string) => (values[key] || "").trim();
  const bytes = (field: string, fallback: number) => {
    const mb = Number(read("MARKAI_MAX_" + field + "_MB") || read("R2_USER_MAX_" + field + "_MB"));
    const size = mb
      ? mb * 1024 * 1024
      : Number(read("MARKAI_MAX_" + field + "_BYTES") || read("R2_USER_MAX_" + field + "_BYTES")) ||
        fallback * 1024 * 1024;
    if (!Number.isSafeInteger(size) || size <= 0) throw new Error("文件额度配置不正确");
    return size;
  };
  const opts: R2Config = {
    endpoint:
      read("R2_ENDPOINT") || "https://" + read("R2_ACCOUNT_ID") + ".r2.cloudflarestorage.com",
    region: read("R2_REGION") || "auto",
    bucket: read("R2_PRIVATE_BUCKET"),
    accessKeyId: read("R2_ACCESS_KEY_ID"),
    secretAccessKey: read("R2_SECRET_ACCESS_KEY"),
    maxFile: bytes("FILE", 30),
    maxTotal: bytes("STORAGE", 500),
    maxAvatar: bytes("AVATAR", 5),
  };
  const publicBucket = read("R2_PUBLIC_BUCKET"),
    base = read("R2_PUBLIC_BASE_URL").replace(/\/+$/, "");
  if (publicBucket && base) {
    const url = new URL(base);
    if (
      publicBucket === opts.bucket ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error("请检查站点头像存储配置");
    opts.avatars = { bucket: publicBucket, base };
  }
  const endpoint = new URL(opts.endpoint);
  if (
    endpoint.protocol !== "https:" ||
    !endpoint.hostname.endsWith(".r2.cloudflarestorage.com") ||
    endpoint.username ||
    endpoint.password ||
    !opts.accessKeyId ||
    !opts.secretAccessKey ||
    !opts.bucket
  )
    throw new Error("请检查站点私有存储配置");

  return opts;
}
