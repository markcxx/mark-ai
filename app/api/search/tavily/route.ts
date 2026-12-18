import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest, enforceRateLimit } from "@/lib/api/security";
import { searchTavily } from "@/lib/search/tavily";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const authorization = await authorizeApiRequest(req);
    if (!authorization.authorized) return authorization.response;
    const limited = enforceRateLimit({ key: authorization.key, limit: 30, scope: "search" });
    if (limited) return limited;

    const body = await req.json().catch(() => null);
    const query = typeof body?.query === "string" ? body.query.trim() : "";

    if (!query || query.length > 500) {
      return NextResponse.json({ error: "请输入不超过 500 个字符的搜索内容" }, { status: 400 });
    }

    const data = await searchTavily({
      maxResults: body.maxResults,
      query,
      searchDepth: body.searchDepth,
      topic: body.topic,
      timeRange: body.timeRange,
      startDate: body.startDate,
      endDate: body.endDate,
      includeDomains: body.includeDomains,
      excludeDomains: body.excludeDomains,
      includeDomainsMode: body.includeDomainsMode,
      chunksPerSource: body.chunksPerSource,
      filterByPublishedDate: body.filterByPublishedDate,
      includeImages: body.includeImages === true,
      signal: req.signal,
    });

    return NextResponse.json(data);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return NextResponse.json({ error: "搜索已取消" }, { status: 499 });
    }

    const status =
      error instanceof Error && "status" in error
        ? Number((error as Error & { status?: number }).status) || 500
        : 500;
    const detail =
      error instanceof Error && "detail" in error
        ? (error as Error & { detail?: string }).detail
        : undefined;
    const message =
      error instanceof Error && /[一-龥]/.test(error.message)
        ? error.message
        : "联网搜索失败，请稍后重试";

    if (status >= 500) console.error("Tavily search error:", error);

    return NextResponse.json({ detail, error: message }, { status });
  }
}
