import { changedDrafts, type Drafts } from "../../shared/drafts";
import { toast } from "sonner";
import { api, ApiError, errorText, type Saved } from "./api";
import { useRuntime } from "@/stores/runtime";

const revisions = new Map<string, number>();
const due = new Map<string, number>();
const pending = new Map<string, unknown>();
const timers = new Map<string, number>();
const inflight = new Map<string, Promise<void>>();
const errors = new Set<string>();
let savedDrafts: Drafts = {};
export function initRevisions(records: Saved[]) {
  const found = records.find((d) => d.id === "drafts");
  savedDrafts = structuredClone((found?.data.drafts as Drafts | undefined) ?? {});
  for (const doc of records) revisions.set(doc.id, doc.revision);
}
export function schedule(id: string, data: unknown, delay = 250) {
  pending.set(id, data);
  const when = Date.now() + delay;
  if (timers.has(id) && when >= (due.get(id) ?? 0)) return;
  window.clearTimeout(timers.get(id));
  due.set(id, when);
  timers.set(
    id,
    window.setTimeout(() => {
      void flush(id).catch(() => {});
    }, delay),
  );
}
function status() {
  const next = errors.size ? "error" : inflight.size ? "saving" : "ready";
  if (useRuntime.getState().sync !== next) useRuntime.setState({ sync: next });
}
// Serialize per document. Slow requests can never overwrite newer edits.
export async function flush(id: string, leaving = false): Promise<void> {
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  due.delete(id);
  const active = inflight.get(id);
  if (active) {
    await active;
    if (pending.has(id)) return flush(id, leaving);
    return;
  }
  if (!pending.has(id) || !useRuntime.getState().actor) return;
  const data = pending.get(id);
  pending.delete(id);
  // Register the write before it can finish. A draft patch with no changes
  // intentionally completes without waiting for a network round trip.
  const job = Promise.resolve().then(async () => {
    try {
      const drafts = id === "drafts" && data ? (data as { drafts: Drafts }).drafts : null;
      const changes = drafts ? changedDrafts(savedDrafts, drafts) : null;
      if (changes?.length !== 0) {
        const payload = changes ?? { id, data, revision: revisions.get(id) ?? 0 };
        const saved = await api<{ revision: number }>(
          changes ? "documents/drafts" : "documents",
          changes ? "PATCH" : "PUT",
          payload,
          undefined,
          leaving && JSON.stringify(payload).length < 20000,
        );
        revisions.set(id, saved.revision);
      }
      if (id === "drafts") savedDrafts = drafts ?? {};
      if (errors.has(id)) toast.dismiss("sync-" + id);
      errors.delete(id);
    } catch (e) {
      if (!pending.has(id)) pending.set(id, data);
      errors.add(id);
      toast.error(errorText(e), {
        id: "sync-" + id,
        duration: Infinity,
        action:
          e instanceof ApiError && e.status === 409
            ? undefined
            : {
                label: "重新保存",
                onClick: () => {
                  void flush(id).catch(() => {});
                },
              },
      });
      throw e;
    } finally {
      inflight.delete(id);
      status();
    }
  });
  inflight.set(id, job);
  status();
  return job;
}
export async function flushAll(leaving = false) {
  const keys = new Set([...pending.keys(), ...inflight.keys()]);
  await Promise.all([...keys].map((id) => flush(id, leaving)));
}
export function discardUnsaved(id: string) {
  errors.delete(id);
  pending.delete(id);
  window.clearTimeout(timers.get(id));
  timers.delete(id);
  due.delete(id);
  status();
}
