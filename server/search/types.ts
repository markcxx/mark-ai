export type WebSearchResult = {
  citationId?: number;
  content?: string;
  favicon?: string;
  publishedDate?: string;
  score?: number;
  title: string;
  url: string;
};
export type WebImage = {
  id: string;
  url: string;
  title: string;
  description?: string;
  sourceUrl?: string;
};
export type WebRetrievalDetails = {
  requestedProvider?: "auto" | "tavily" | "firecrawl";
  provider: string;
  mode: string;
  cached?: boolean;
  attempts: {
    provider: string;
    mode: string;
    durationMs: number;
    outcome: "pending" | "accepted" | "unusable" | "cancelled" | "error";
  }[];
};
