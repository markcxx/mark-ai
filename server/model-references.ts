import { directory, publicModelId } from "./catalog";

// Project only structured references from pre-directory workspaces. Prompts,
// imported files, quoted text and code blocks must be left completely intact.
type Data = Record<string, unknown>;
const object = (value: unknown): value is Data =>
  !!value && typeof value === "object" && !Array.isArray(value);

function replace(row: unknown, key: string) {
  if (object(row) && typeof row[key] === "string") row[key] = publicModelId(row[key]);
}
function references(o: unknown) {
  if (object(o)) for (const k of Object.keys(o)) replace(o, k);
}
function list(o: unknown) {
  return Array.isArray(o) ? o.filter((v): v is string => typeof v === "string") : [];
}
function quotes(row: Data) {
  if (Array.isArray(row.quotes)) for (const excerpt of row.quotes) replace(excerpt, "modelId");
}
export function projectDocument(id: string, value: unknown) {
  if (!object(value)) return;
  if (id === "preferences") {
    replace(value, "defaultModel");
    references(value.auxiliary);
    if (Array.isArray(value.favorites))
      value.favorites = [...new Set(list(value.favorites).map(publicModelId))];
  } else if (id === "generation") {
    references(value.tasks);
  } else if (id === "assistants" && Array.isArray(value.items)) {
    for (const agent of value.items) replace(agent, "model");
  } else if (id === "drafts" && object(value.drafts)) {
    for (const draft of Object.values(value.drafts)) if (object(draft)) quotes(draft);
  } else if (id.startsWith("thread:")) {
    replace(value.options, "modelId");
    if (Array.isArray(value.turns)) {
      for (const turn of value.turns) {
        if (!object(turn)) continue;
        quotes(turn);
        if (Array.isArray(turn.replies))
          for (const reply of turn.replies) {
            replace(reply, "modelId");
            replace(reply, "translator");
          }
      }
    }
  } else if (id === "catalog") {
    const { groups, pools } = directory();
    const hidden = list(value.hidden);
    const excluded = new Set(list(value.excluded));
    // Hiding one old channel should not hide alternatives run by another one.
    value.hidden = hidden.filter((v) => groups.some((g) => g.id === v));
    value.excluded = [...pools]
      .filter(
        ([id, pool]) =>
          excluded.has(id) ||
          pool.routes.every(
            ({ provider, model }) => hidden.includes(provider.id) || excluded.has(model.id),
          ),
      )
      .map(([id]) => id);
  }
}
