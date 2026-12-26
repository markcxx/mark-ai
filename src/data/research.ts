import type { Photo } from "@/lib/types";
export const photoUrl = (item: Photo) =>
  item.previewUrl?.startsWith("/api/web-image?") ? item.previewUrl : (item.url ?? "");
