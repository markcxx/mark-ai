import { evaluationBrand } from "../../shared/evaluation-brands";
import { smallerIsBetter, type Metric } from "../../shared/evaluations";
import { family } from "../../shared/evaluation-family";
import type { Evaluation } from "./catalog";

export type Scope = { vendor: string; query: string; merge: boolean };
export type Ranked = { model: Evaluation; value: number; rank: number };
const compact = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s_.\-()]+/g, "");
function matches(model: Evaluation, scope: Scope) {
  if (scope.vendor && model.vendor !== scope.vendor) return false;
  const term = compact(scope.query);
  return (
    !term ||
    compact(
      model.name +
        " " +
        model.vendor +
        " " +
        (evaluationBrand(model.vendor, model.name).aliases ?? ""),
    ).includes(term)
  );
}

// Rank globally before filtering. Date, size and release qualifiers remain distinct.
export function ranked(input: Evaluation[], metric: Metric, scope: Scope) {
  const direction = smallerIsBetter(metric) ? 1 : -1;
  const ordered = input
    .flatMap((model) => {
      const value = model.scores[metric];
      return value != null && Number.isFinite(value) && value >= 0 ? [{ model, value }] : [];
    })
    .sort(
      (a, b) =>
        direction * (a.value - b.value) ||
        a.model.name.localeCompare(b.model.name) ||
        a.model.id.localeCompare(b.model.id),
    );
  const seen = new Set<string>();
  const result: Ranked[] = [];
  let position = 0,
    rank = 0,
    previous: number | undefined;
  for (const { model, value } of ordered) {
    if (scope.merge) {
      const key = JSON.stringify([model.vendor, family(model.name).toLowerCase()]);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    position++;
    if (previous !== value) rank = position;
    previous = value;
    if (matches(model, scope)) result.push({ model, value, rank });
  }
  return result;
}

export function frontier<T extends { x: number; y: number }>(points: T[], lower: boolean) {
  const sorted = points.slice().sort((a, b) => (lower ? 1 : -1) * (a.x - b.x) || b.y - a.y);
  const best: T[] = [];
  for (const point of sorted) {
    if (!best.length || point.y > best[best.length - 1].y) best.push(point);
  }
  return best;
}
