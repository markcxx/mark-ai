import type { Model } from "../src/data/catalog";
import type { HostedModel, Provider } from "../src/data/providers";
import {
  isCompactionModel,
  manufacturers,
  modelIdentity,
  type ModelGroup,
} from "../shared/model-identity";

export type Target = { provider: Provider; model: HostedModel };
export type Route = Target & { publicId?: string; alternatives?: Target[] };
type Pool = { model: Model; routes: Target[] };
export type ModelIndex = {
  groups: ModelGroup[];
  pools: Map<string, Pool>;
  aliases: Map<string, string>;
};

const priority = (p: Provider) => p.priority ?? 6;
const weight = (p: Provider) => p.weight ?? 100;
const features = new Set(["推理", "工具", "视觉", "绘图", "文件", "语音", "视频", "联网"]);
function synopsis(m: Model) {
  if (m.image)
    return m.features.includes("视觉")
      ? "根据描述生成图片，或上传一张参考图进行编辑。"
      : "通过文字描述生成图片。";
  const tasks = [
    /code|codex/i.test(m.name)
      ? "代码编写与审查"
      : /flash|lite|mini\b/i.test(m.name)
        ? "快速问答"
        : /pro|opus|max/i.test(m.name)
          ? "复杂问题分析"
          : "对话与写作",
    m.features.includes("视觉") && "图片理解",
    m.features.includes("推理") && "多步推理",
    m.features.includes("工具") && "调用技能",
  ].filter(Boolean);
  return "适合" + tasks.join("、") + "。";
}

function edition(remoteId: string) {
  const tail = remoteId.match(/-(20\d\d-\d\d-\d\d|\d{8}|\d{6}|\d{4})$/)?.[1];
  if (!tail) return Number.MAX_SAFE_INTEGER;
  const date = tail.replaceAll("-", "");
  return Number(date.length === 6 ? "20" + date : date);
}
function endpointOrder(a: Target, b: Target) {
  return (
    priority(b.provider) - priority(a.provider) ||
    a.provider.id.localeCompare(b.provider.id) ||
    edition(b.model.remoteId) - edition(a.model.remoteId)
  );
}
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const version = (m: Model) => m.name.match(/\d+(?:\.\d+)*/)?.[0] ?? "";
const tier = (m: Model) =>
  /Astra|Neon|Opus|Max|Pro/i.test(m.name) ? 0 : /Flash|Lite|Mini\b/i.test(m.name) ? 2 : 1;
function modelOrder(a: Model, b: Model) {
  return (
    Number(!!a.image) - Number(!!b.image) ||
    collator.compare(version(b), version(a)) ||
    tier(a) - tier(b) ||
    collator.compare(b.name, a.name)
  );
}

// Only the fields below may leave the channel registry. A channel's annotation,
// remote name, credentials, protocol or endpoint must not become public metadata.
function toDisplayModel(
  id: string,
  name: string,
  group: ModelGroup,
  first: HostedModel,
  routes: Target[],
): Model {
  const same = routes.filter((r) => priority(r.provider) === priority(routes[0].provider));
  const model: Model = {
    id,
    name,
    family: group.name,
    logo: group.logo,
    color: group.color,
    image: !!first.image,
    context: Math.min(...same.map((r) => r.model.context)),
    features: [...new Set(first.features)].filter(
      (f) => features.has(f) && same.every((r) => r.model.features.includes(f)),
    ),
    description: "",
  };
  model.description = synopsis(model);
  return model;
}

export function compileModels(
  providers: Provider[],
  legacy: Record<string, string> = {},
): ModelIndex {
  const aliases = new Map(Object.entries(legacy));
  const grouped = new Map<
    string,
    { identity: ReturnType<typeof modelIdentity>; routes: Target[] }
  >();
  for (const provider of providers) {
    for (const model of provider.models) {
      const identity = modelIdentity(model);
      aliases.set(model.id, identity.id);
      if (
        !provider.enabled ||
        !model.published ||
        isCompactionModel(model) ||
        weight(provider) <= 0
      )
        continue;
      const group = grouped.get(identity.id) ?? { identity, routes: [] as Target[] };
      group.routes.push({ provider, model });
      grouped.set(identity.id, group);
    }
  }
  const pools = new Map<string, Pool>();
  const byBrand = new Map<string, ModelGroup>();
  for (const [id, { identity, routes }] of grouped) {
    const { brand, name } = identity;
    routes.sort(endpointOrder);
    const group: ModelGroup = byBrand.get(brand.id) ?? { ...brand, models: [] };
    const display = toDisplayModel(id, name, group, routes[0].model, routes);
    group.models.push(display);
    byBrand.set(brand.id, group);
    pools.set(id, { model: display, routes });
  }
  const groups = manufacturers.flatMap(({ id }) => {
    const group = byBrand.get(id);
    if (!group) return [];
    group.models.sort(modelOrder);
    return [group];
  });
  return { groups, pools, aliases };
}

// A channel with several dated IDs gets one vote, not a vote per snapshot.
// Put the most recent viable edition first, with alternative providers ahead of
// older editions at the same priority. The caller pins the winner for tool rounds.
export function orderedTargets(pool: Pool, preferId?: string, random = Math.random) {
  const candidates = pool.routes.filter(
    ({ model }) =>
      model.context >= pool.model.context &&
      pool.model.features.every((f) => model.features.includes(f)),
  );
  const order: Target[] = [];
  const pending = new Map<string, Target[]>();
  for (const route of candidates) {
    const key = route.provider.id;
    if (!pending.has(key)) pending.set(key, []);
    pending.get(key)!.push(route);
  }
  while (pending.size) {
    const best = Math.max(...Array.from(pending.values(), (r) => priority(r[0].provider)));
    const eligible = Array.from(pending.values()).filter((r) => priority(r[0].provider) === best);
    const secondary: Target[] = [];
    while (eligible.length) {
      let pick = random() * eligible.reduce((sum, r) => sum + weight(r[0].provider), 0);
      const n = eligible.findIndex((r) => (pick -= weight(r[0].provider)) < 0);
      const [[first, ...older]] = eligible.splice(Math.max(0, n), 1);
      order.push(first);
      secondary.push(...older);
      pending.delete(first.provider.id);
    }
    order.push(...secondary);
  }
  const index = preferId ? order.findIndex((r) => r.model.id === preferId) : -1;
  if (index > 0) order.unshift(...order.splice(index, 1));
  return order;
}
