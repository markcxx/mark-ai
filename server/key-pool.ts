import { createHash } from "node:crypto";
import { splitKeys } from "../shared/keys";

type State = { signature: string; next: number; until: number[] };
const pools = new Map<string, State>();

// Reserve the starting slot synchronously, before concurrent requests reach fetch.
// The process keeps only a pool fingerprint, positions and expiry times.
export function rotateKeys(scope: string, values: string[], probeIfAllFailed = true) {
  const keys = splitKeys(...values);
  if (!keys.length) keys.push(""); // Local channels may be unauthenticated.
  const signature = createHash("sha256").update(JSON.stringify(keys)).digest("hex");
  let pool = pools.get(scope);
  if (pool?.signature !== signature) {
    pool = { signature, next: 0, until: keys.map(() => 0) };
    pools.set(scope, pool);
  }
  const state = pool;
  const now = Date.now();
  const indices = keys.map((_, offset) => (state.next + offset) % keys.length);
  const ready = indices.filter((i) => state.until[i] <= now);
  // If all keys failed, a fresh operation can probe one again.
  if (!ready.length && !probeIfAllFailed) return [];
  const slots = ready.length ? ready : [indices[0]];
  state.next = (slots[0] + 1) % keys.length;
  return slots.map((i) => ({
    key: keys[i],
    rejected(status: number) {
      if (![401, 402, 403, 429, 432, 433].includes(status)) return false;
      state.until[i] = Date.now() + (status === 429 ? 60_000 : 300_000);
      return true;
    },
  }));
}

export async function withKeys(
  scope: string,
  keys: string[],
  signal: AbortSignal,
  send: (key: string) => Promise<Response>,
) {
  signal.throwIfAborted();
  const slots = rotateKeys(scope, keys, false);
  for (const [index, slot] of slots.entries()) {
    signal.throwIfAborted();
    const response = await send(slot.key);
    if (!slot.rejected(response.status) || index === slots.length - 1) return response;
    await response.body?.cancel();
  }
  throw new Error("服务密钥暂时不可用，请稍后重试或在后台检查配额和密钥");
}
