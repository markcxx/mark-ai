import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";

const handler = toNextJsHandler(auth);

export const { GET } = handler;

export const POST = async (req: Request) => {
  const cloned = req.clone();
  try {
    await cloned.json();
  } catch {
    const message = "请求内容不是有效的 JSON，请检查后重试";
    return Response.json({ code: "INVALID_JSON", message, error: message }, { status: 400 });
  }
  return handler.POST(req);
};
