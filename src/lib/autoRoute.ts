import type { Model } from "@/data/catalog";
import type { Generation } from "@/stores/generation";
import type { Draft } from "./types";

type Mode = Generation["autoRouteMode"];
const fast = /(flash|haiku|lite|mini|turbo|nano|air|speed)/i;
const strong = /(pro(?:$|[-./])|opus|ultra|max|sonnet|reasoner|thinking|^gpt-[56]\b|^o\d)/i;
function rank(model: Model, mode: Mode) {
  const id = model.id.split("/").at(-1)!;
  if (mode === "speed") return fast.test(id) ? 2 : model.features.includes("推理") ? 0 : 1;
  if (mode === "quality")
    return (
      (model.features.includes("推理") ? 1 : 0) +
      (strong.test(id) ? 2 : 0) -
      (fast.test(id) ? 2 : 0)
    );
  return 0;
}
// Manual selections never reach this function. Within Auto, explicit task bindings win.
export function chooseAutoModel(
  preferred: Model | undefined,
  models: Model[],
  draft: Draft,
  needsTools: boolean,
  vision: string,
  settings: Pick<Generation, "autoRouteMode" | "autoVisionRoute" | "autoLongCtxRoute">,
) {
  const images = draft.files.some((f) => f.kind === "image");
  const candidates = models.filter(
    (m) =>
      !m.image &&
      (!images || m.features.includes("视觉")) &&
      (!needsTools || m.features.includes("工具")),
  );
  if (!candidates.length || (images && !settings.autoVisionRoute)) return preferred;
  const forced = images && candidates.find((m) => m.id === vision);
  if (forced) return forced;
  const chars =
    draft.text.length +
    draft.files.reduce(
      (n, file) =>
        n +
        (file.content?.length ||
          (["text", "code", "markdown", "html"].includes(file.kind) ? (file.bytes ?? 0) / 2 : 0)),
      0,
    );
  const compatible = candidates.find((m) => m.id === preferred?.id) ?? candidates[0];
  let choice = compatible;
  for (const candidate of candidates)
    if (rank(candidate, settings.autoRouteMode) > rank(choice, settings.autoRouteMode))
      choice = candidate;
  if (settings.autoLongCtxRoute && chars > choice.context * 1000)
    choice = candidates.toSorted((a, b) => b.context - a.context)[0];
  return choice;
}
