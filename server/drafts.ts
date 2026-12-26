import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { filledDraft } from "../shared/drafts";
import { ensure } from "./errors";

// Never copy a whole stale draft map over changes from another window.
const draft = z
  .looseObject({
    text: z.string(),
    files: z.array(z.looseObject({ id: z.string() })),
    quotes: z.array(z.looseObject({ text: z.string() })).optional(),
  })
  .nullable();
export const draftEdits = z
  .array(
    z.object({
      slot: z.string().regex(/^[\w.-]{1,160}$/),
      before: draft,
      after: draft,
    }),
  )
  .min(1);

type StoredDrafts = Record<string, NonNullable<z.infer<typeof draft>>>;
export function applyDraftEdits(current: StoredDrafts, changes: z.infer<typeof draftEdits>) {
  const next = new Map(Object.entries(current));
  for (const { slot, before, after } of changes) {
    const existing = filledDraft(next.get(slot));
    // Accept an identical result if a previous response was lost in transit.
    if (isDeepStrictEqual(existing, after)) continue;
    ensure(
      isDeepStrictEqual(existing, before),
      "另一个窗口已修改同一份草稿，请复制本页文字后刷新。",
      409,
    );
    if (after) next.set(slot, after);
    else next.delete(slot);
  }
  return Object.fromEntries(next);
}
