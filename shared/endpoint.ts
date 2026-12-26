import type { Protocol } from "../src/data/providers";

export function validEndpoint(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
// The form accepts either an API root or a complete invocation URL.
export function baseEndpoint(endpoint: string) {
  return endpoint
    .trim()
    .replace(/\/+$/, "")
    .replace(
      /\/(?:chat\/completions|messages|responses|api\/(?:chat|tags)|images\/(?:generations|edits)|models(?:\/[^/]+:(?:streamGenerateContent|generateContent))?)$/,
      "",
    );
}
export function chatEndpoint(endpoint: string, protocol: Protocol, model?: string, stream = true) {
  const root = baseEndpoint(endpoint);
  if (!root) return "";
  switch (protocol) {
    case "responses":
      return root + "/responses";
    case "anthropic":
      return root + "/messages";
    case "google":
      return (
        root +
        "/models/" +
        (model ? encodeURIComponent(model.replace(/^models\//, "")) : "{model}") +
        (stream ? ":streamGenerateContent?alt=sse" : ":generateContent")
      );
    case "ollama":
      return root + "/api/chat";
    default:
      return root + "/chat/completions";
  }
}
