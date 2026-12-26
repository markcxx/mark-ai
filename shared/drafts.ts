import type { Draft } from "../src/lib/types";

export type Drafts = Record<string, Draft>;
export type DraftChange = { slot: string; before: Draft | null; after: Draft | null };

// An empty composer is equivalent to an absent draft. This also lets older
// snapshots with explicit empty entries coexist with the new sparse format.
export function filledDraft<T extends { text: string; files: unknown[]; quotes?: unknown[] }>(
  item?: T | null,
) {
  return item && (item.text || item.files?.length || item.quotes?.length) ? item : null;
}

export function changedDrafts(previous: Drafts, current: Drafts): DraftChange[] {
  const result: DraftChange[] = [];
  for (const slot of new Set([...Object.keys(previous), ...Object.keys(current)])) {
    if (previous[slot] === current[slot]) continue;
    const before = filledDraft(previous[slot]);
    const after = filledDraft(current[slot]);
    if (JSON.stringify(before) !== JSON.stringify(after)) result.push({ slot, before, after });
  }
  return result;
}
