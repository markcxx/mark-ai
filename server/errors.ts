export class RequestError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
export function ensure(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new RequestError(status, message);
}
export function publicError(error: unknown) {
  if (error instanceof RequestError) return error.message;
  if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name))
    return "请求超时或已取消，请重试";
  return "无法连接到服务，请检查接口、网络和配置后重试";
}
