import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

import * as sessions from "./route";
import * as session from "./[sessionId]/route";
import * as messages from "./[sessionId]/messages/route";
import * as message from "./[sessionId]/messages/[messageId]/route";
import * as title from "./[sessionId]/title/route";

const mocks = vi.hoisted(() => ({
  local: vi.fn(),
  list: vi.fn(),
  getSession: vi.fn(),
  find: vi.fn(),
  create: vi.fn(),
  after: vi.fn(),
}));
vi.mock("@/lib/env", () => ({ isLocalMode: mocks.local, isCloudMode: () => !mocks.local() }));
vi.mock("next/headers", () => ({ headers: () => new Headers() }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: mocks.after,
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/lib/chat/storage", () => ({
  getChatSession: mocks.find,
  listChatSessions: mocks.list,
  createChatSession: mocks.create,
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.local.mockReturnValue(false);
});

it("returns the same JSON login error before accessing storage when the cloud session expired", async () => {
  const context = { params: Promise.resolve({ sessionId: "s", messageId: "m" }) };
  for (const handler of [
    sessions.GET,
    sessions.POST,
    session.GET,
    session.PATCH,
    session.DELETE,
    messages.PUT,
    messages.POST,
    message.PATCH,
    message.DELETE,
    title.POST,
  ]) {
    const result = await handler(new NextRequest("https://example.test/api/sessions"), context);
    expect(result.status).toBe(401);
    expect(await result.json()).toEqual({ error: "请先登录" });
  }
  expect(mocks.list).not.toHaveBeenCalled();
  expect(mocks.find).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
});

it("keeps local history available without a login", async () => {
  mocks.local.mockReturnValue(true);
  mocks.list.mockResolvedValue([]);
  const response = await sessions.GET(new NextRequest("https://example.test/api/sessions"));
  expect(response.status).toBe(200);
  expect(mocks.list).toHaveBeenCalledWith("local", expect.any(Object));
  expect(mocks.getSession).not.toHaveBeenCalled();
});

it("keeps deferred platform recording and the authenticated owner on creation", async () => {
  mocks.getSession.mockResolvedValue({ user: { id: "u" } });
  mocks.create.mockResolvedValue({ id: "s" });
  const response = await sessions.POST(
    new NextRequest("https://example.test/api/sessions", { method: "POST", body: "{}" }),
  );
  expect(response.status).toBe(201);
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ userId: "u" }));
  expect(mocks.after).toHaveBeenCalledWith(expect.any(Function));
});

it.each(["null", "[1]", "{"])("rejects invalid session JSON %s before any write", async (body) => {
  mocks.local.mockReturnValue(true);
  mocks.find.mockResolvedValue({ id: "s", title: "原始标题" });
  const context = { params: Promise.resolve({ sessionId: "s" }) };
  for (const handler of [sessions.POST, session.PATCH, title.POST]) {
    const result = await handler(
      new NextRequest("https://example.test/api/sessions", { method: "POST", body }),
      context,
    );
    expect(result.status).toBe(400);
    expect(await result.json()).toEqual({ error: "请求内容格式无效，请检查后重试" });
  }
  expect(mocks.create).not.toHaveBeenCalled();
});
