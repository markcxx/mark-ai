import { RequestError } from "../errors";
import type { Route, Target } from "../model-index";

export class UpstreamError extends RequestError {
  constructor(
    public upstreamStatus: number,
    message: string,
    public issue?: "tool_schema" | "stream_options",
  ) {
    super(upstreamStatus === 429 ? 429 : 502, message);
  }
}
function transient(error: unknown, image: boolean) {
  if (error instanceof UpstreamError) {
    const code = error.upstreamStatus;
    return (
      error.issue === "tool_schema" ||
      [401, 403, 404, 429].includes(code) ||
      (!image && (code === 408 || code >= 500))
    );
  }
  // An image may have been billed already when its download failed.
  if (image) return false;
  if (error instanceof RequestError) return [429, 502, 503, 504].includes(error.statusCode);
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" ||
      error instanceof SyntaxError ||
      (error instanceof TypeError && !!error.cause))
  );
}

// A plan belongs to exactly one request. Pin the first successful route before
// replaying signed messages or executing tools. Never splice two outputs.
export async function attemptRoutes<T>(
  route: Route,
  signal: AbortSignal,
  run: (target: Target, started: () => void) => Promise<T>,
) {
  const targets: Target[] = [route, ...(route.alternatives ?? [])];
  let started = false;
  for (const [i, target] of targets.entries()) {
    signal.throwIfAborted();
    try {
      const result = await run(target, () => {
        started = true;
      });
      if (route.alternatives) {
        route.provider = target.provider;
        route.model = target.model;
        route.alternatives = undefined;
      }
      return result;
    } catch (error) {
      signal.throwIfAborted();
      if (started || i + 1 === targets.length || !transient(error, !!target.model.image))
        throw error;
    }
  }
  throw new RequestError(503, "该模型暂时无法使用，请稍后重试");
}
