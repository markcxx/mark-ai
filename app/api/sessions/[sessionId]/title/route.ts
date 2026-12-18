import { NextRequest, NextResponse } from "next/server";

import { getCurrentStorageOwnerId } from "@/lib/auth-helpers";
import { getChatSession, updateChatSessionTitle } from "@/lib/chat/storage";
import { generateConversationTitle } from "@/lib/chat/title";
import type { Message } from "@/lib/chat/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const isMessage = (value: unknown): value is Message => {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<Message>;
  return (
    typeof message.id === "string" &&
    typeof message.content === "string" &&
    (message.role === "user" || message.role === "model")
  );
};

export async function POST(req: NextRequest, context: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await context.params;
  const userId = await getCurrentStorageOwnerId();
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  const currentSession = await getChatSession(sessionId, userId);
  if (!currentSession) {
    return NextResponse.json({ error: "会话不存在或无权访问" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "请求内容格式无效，请检查后重试" }, { status: 400 });
  }
  const messages = Array.isArray(body.messages) ? body.messages.filter(isMessage) : [];
  const result = await generateConversationTitle(messages, currentSession.title);
  const session = await updateChatSessionTitle(sessionId, result.title, userId);

  return NextResponse.json({ session, title: result.title, titleModel: result.titleModel });
}
