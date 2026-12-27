import { splitKeys } from "../shared/keys";
import type { CheckStamp, ModelChecks } from "../shared/model-checks";
import type { Provider } from "../src/data/providers";
import { isCompactionModel, isPublicId } from "../shared/model-identity";
import { compileModels, orderedTargets, type ModelIndex, type Route } from "./model-index";
export type { Route } from "./model-index";
import { config, revision } from "./db";
import { ensure } from "./errors";

export type Facilities = {
  autoModel?: string;
  router?: string;
  analysis?: string;
  translation: string;
  title: string;
  speech: {
    provider: string;
    model: string;
    endpoint: string;
    key: string;
    voice: string;
    language: string;
  };
  search: { tavily: string; firecrawl: string };
};
export const defaults: Facilities = {
  translation: "",
  title: "",
  speech: { provider: "", model: "", endpoint: "", key: "", voice: "", language: "Auto" },
  search: { tavily: "", firecrawl: "" },
};
export const facilities = () => config("facilities", defaults);
// Explicitly prefer measured low-latency text models. Never substitute a
// random flagship when an operator disables the classifier or its channel.
export function defaultRouter() {
  const models = directory().pools;
  return [
    "deepseek/deepseek-v4.1-flash",
    "qwen/qwen-3.8-flash",
    "doubao/doubao-2.1-lite",
    "deepseek/deepseek-v4-flash",
  ].find((id) => models.has(id));
}
// Auto binds to one public model. Channel rotation stays inside that model's pool.
export function autoAnswerModel() {
  const id = publicModelId(facilities().autoModel ?? "");
  const model = directory().pools.get(id)?.model;
  return model && !model.image && !/auto[- ]review/i.test(model.name) ? id : "";
}
export function publicFacilities(admin: boolean) {
  const { speech, search, analysis, translation, title } = facilities();
  return {
    revision: revision("facilities"),
    autoModel: autoAnswerModel(),
    router: admin ? (facilities().router ?? "") : undefined,
    routerDefault: admin ? directory().pools.get(defaultRouter() ?? "")?.model.name : undefined,
    analysis: admin && !!analysis,
    keyCounts: admin
      ? {
          tavily: splitKeys(search.tavily).length,
          firecrawl: splitKeys(search.firecrawl).length,
          speech: splitKeys(speech.key).length,
          analysis: splitKeys(analysis).length,
        }
      : undefined,
    translation: publicModelId(translation),
    title: publicModelId(title),
    speech: {
      // Only the voice picker protocol is needed outside the admin form.
      provider:
        admin || !speech.provider || speech.provider === "openai" ? speech.provider : "dashscope",
      model: speech.model,
      voice: speech.voice,
      language: speech.language,
      configured: !!(speech.key && speech.endpoint),
      endpoint: admin ? speech.endpoint : undefined,
    },
    search: { tavily: !!search.tavily, firecrawl: !!search.firecrawl },
  };
}
export const providers = () => config<Provider[]>("providers", []);
let cached: { key: string; value: ModelIndex } | undefined;
export function directory() {
  const key = revision("providers") + ":" + revision("model-aliases");
  if (!cached || key !== cached.key) {
    cached = { key, value: compileModels(providers(), config("model-aliases", {})) };
  }
  return cached.value;
}

// Documents and old application settings can reference a provider/model pair.
// Aliases remain private. The client only ever sees an ID in the public namespace.
export function publicModelId(reference: string) {
  if (!reference || !reference.includes("/")) return reference;
  const { pools, aliases } = directory();
  const seen = new Set<string>();
  let id = reference;
  while (!pools.has(id) && aliases.has(id) && !seen.has(id)) {
    seen.add(id);
    id = aliases.get(id)!;
  }
  return pools.has(id) || isPublicId(id) ? id : "other/unavailable";
}
function safeProvider(p: Provider): Provider {
  const { apiKey, backupKeys, customHeaders, ...publicData } = p;
  return {
    ...publicData,
    models: p.models.map((m) => (isCompactionModel(m) ? { ...m, published: false } : m)),
    credential: !!apiKey,
    backupKeys: backupKeys?.map((_k, i) => "••••" + (i + 1)),
    customHeaders: customHeaders?.map((h) => ({ key: h.key, value: "••••" })),
  };
}
export function publicCatalog() {
  return {
    revision: revision("providers"),
    providers: directory().groups,
    facilities: publicFacilities(false),
  };
}
// Only invoked by authenticated admin endpoints. Opening the workbench as
// an owner still starts with the same model list as a guest.
export function operatorCatalog() {
  const { title, translation } = facilities();
  const connections = config<Record<string, CheckStamp>>("provider-checks", {});
  return {
    ...publicCatalog(),
    channels: providers().map((p) => {
      const stamp = Object.hasOwn(connections, p.id) ? connections[p.id] : undefined;
      return { ...safeProvider(p), latency: stamp?.ok ? stamp.latency : null, connection: stamp };
    }),
    // Stable priority tiers for the admin inspector. Live calls still use
    // weighted selection within a tier.
    routes: Object.fromEntries(
      [...directory().pools].map(([id, pool]) => [
        id,
        orderedTargets(pool, undefined, () => 0).map((t) => t.model.id),
      ]),
    ),
    checks: config<ModelChecks>("model-checks", {}),
    bindings: { title, translation },
    facilities: publicFacilities(true),
  };
}

export function routeFor(id: string, pin = false): Route & { publicId: string } {
  const index = directory();
  const publicId = publicModelId(id);
  const pool = index.pools.get(publicId);
  ensure(pool, "该模型暂不可用，请重新选择模型。", 404);
  const [first, ...alternatives] = orderedTargets(pool, pin ? id : undefined);
  ensure(first, "该模型暂不可用，请重新选择模型。", 404);
  return { ...first, publicId, alternatives };
}
