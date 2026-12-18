export const CLIENT_PLATFORMS = ["web", "unknown"] as const;
export type ClientPlatform = (typeof CLIENT_PLATFORMS)[number];
export const CLIENT_PLATFORM_LABELS: Record<ClientPlatform, string> = {
  web: "Web",
  unknown: "未知",
};

export type UserPlatformUsage = {
  platform: ClientPlatform;
  firstSeenAt: string;
  lastSeenAt: string;
};

// Client-provided metadata is for display/analytics only, never authorization.
export function identifyClient(requestHeaders: Headers): ClientPlatform {
  const agent = requestHeaders.get("user-agent") || "";
  return /^Mozilla\/5\.0\b/.test(agent) && /(?:Chrome|Firefox|Safari|Edg)\//.test(agent)
    ? "web"
    : "unknown";
}
