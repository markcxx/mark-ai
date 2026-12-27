import type { FastifyInstance } from "fastify";
import { thinkingParameters } from "../shared/thinking-parameters";
import { splitKeys, maxKeys } from "../shared/keys";
import { z } from "zod";
import { isCompactionModel, manufacturers, modelIdentity } from "../shared/model-identity";
import { admin } from "./auth";
import {
  providers,
  directory,
  publicModelId,
  facilities,
  operatorCatalog,
  type Facilities,
} from "./catalog";
import { audit, config, revision, editConfig } from "./db";
import { ensure, publicError } from "./errors";
import { validEndpoint } from "../shared/endpoint";
import { discover } from "./ai/network";
import { clientSignal } from "./ai/services";
import { verifyModel } from "./ai/model-check";
import type { ModelChecks, CheckStamp } from "../shared/model-checks";
import type { Provider } from "../src/data/providers";

const key = z
  .string()
  .trim()
  .max(16384)
  .regex(/^[^\r\n]*$/);
const id = z.string().regex(/^[\w.-]{1,100}$/);
const label = z.string().trim().min(1).max(320);
const endpoint = z.string().trim().max(2048).refine(validEndpoint);
const header = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z\d_-]+$/i)
    .refine(
      (s) =>
        !/^(host|content-length|connection|transfer-encoding|upgrade|cookie|forwarded|x-forwarded-.+|proxy-.+)$/i.test(
          s,
        ),
    ),
  value: key,
});
const model = z.object({
  manufacturer: z.enum(manufacturers.map((b) => b.id)).optional(),
  id: label,
  name: label,
  remoteId: label,
  family: label,
  logo: id,
  color: z.string().max(60).optional(),
  published: z.boolean(),
  description: z.string().max(5000),
  image: z.boolean().optional(),
  context: z.number().int().min(1).max(100000),
  features: z.array(label).max(30),
  maxOutput: z.number().positive().max(10_000_000).optional(),
  tags: z.array(label).max(50).optional(),
});
const spec = z.object({
  id,
  name: label,
  logo: id,
  color: z.string().max(60).optional(),
  endpoint,
  imageEndpoint: endpoint.optional(),
  enabled: z.boolean(),
  protocol: z.enum(["openai", "responses", "anthropic", "google", "ollama"]),
  thinkingParameter: z.enum(thinkingParameters).optional(),
  credential: z.boolean(),
  apiKey: key.optional(),
  backupKeys: z
    .array(key)
    .max(maxKeys - 1)
    .optional(),
  customHeaders: z.array(header).max(48).optional(),
  latency: z.number().nullable().default(null),
  timeout: z.enum(["30", "60", "120", "300"]).optional(),
  retries: z.enum(["0", "1", "2", "3"]).optional(),
  channelTag: z.string().max(64).optional(),
  priority: z.number().min(0).max(10).optional(),
  weight: z.number().min(0).max(1000).optional(),
  rpmLimit: z.number().min(0).max(100000).optional(),
  note: z.string().max(5000).optional(),
  isCustom: z.boolean().optional(),
  models: z.array(model).max(10000),
});
const rev = z.number().int().nonnegative();
function checkVersion(value: number, name = "providers") {
  ensure(value === revision(name), "配置已在其他窗口变更，请刷新后重试", 409);
}
function resolveSecrets(draft: Provider, saved?: Provider): Provider {
  const sameRoute =
    !!saved && saved.endpoint === draft.endpoint && saved.imageEndpoint === draft.imageEndpoint;
  const primary = draft.apiKey || (draft.credential && sameRoute ? saved.apiKey : "");
  ensure(!draft.credential || primary, "地址变更或新建渠道时请重新输入密钥");
  const extra = (draft.backupKeys || []).map((value) => {
    const index = value.match(/^••••(\d+)$/);
    if (!index) return value;
    const prev = sameRoute && saved.backupKeys?.[Number(index[1]) - 1];
    ensure(prev, "请为新地址重新填写轮询密钥");
    return prev;
  });
  const [apiKey = "", ...backupKeys] = splitKeys(primary, ...extra);
  ensure(backupKeys.length < maxKeys, "单个渠道最多配置 " + maxKeys + " 把密钥");
  ensure(!draft.enabled || apiKey || draft.protocol === "ollama", "请先为该渠道设置密钥");
  const customHeaders = (draft.customHeaders || []).map((h) => {
    if (h.value !== "••••") return h;
    const old = sameRoute && saved.customHeaders?.find((prev) => prev.key === h.key);
    ensure(old, "请为新地址或新请求头重新填写值");
    return old;
  });
  const ids = new Set<string>();
  const models = draft.models.map((m) => {
    ensure(!ids.has(m.remoteId), "一个渠道内不能有重复模型");
    ids.add(m.remoteId);
    return {
      ...m,
      id: draft.id + "/" + m.remoteId,
      published: m.published && !isCompactionModel(m),
      family: draft.name,
      image: m.features.includes("绘图") || m.image,
    };
  });
  return {
    ...draft,
    apiKey,
    credential: !!apiKey,
    models,
    backupKeys,
    customHeaders,
    latency: null,
  };
}
// Numeric entries reference saved positions at the checked revision. The client
// can preserve or remove those positions without receiving the actual values.
const poolField = z
  .array(z.union([z.number().int().nonnegative(), key.min(1)]))
  .max(maxKeys)
  .optional();
function resolvePool(
  saved: string | undefined,
  entries: z.infer<typeof poolField>,
  fallback: string | undefined,
  sameEndpoint = true,
) {
  if (!entries) {
    ensure(!fallback || sameEndpoint, "更换语音地址时请重新输入密钥");
    return fallback ?? "";
  }
  const existing = splitKeys(saved);
  const keys = splitKeys(
    ...entries.map((item) => {
      if (typeof item === "string") return item;
      ensure(sameEndpoint, "更换语音地址时请重新输入密钥");
      ensure(existing[item], "密钥配置已变更，请刷新后重试", 409);
      return existing[item];
    }),
  );
  ensure(keys.length <= maxKeys, "单个服务最多配置 " + maxKeys + " 把密钥");
  return keys.join(",");
}
const serviceFields = z.object({
  keyPools: z
    .object({ speech: poolField, tavily: poolField, firecrawl: poolField, analysis: poolField })
    .optional(),
  analysis: z.object({ key: key.optional(), remove: z.boolean().optional() }).optional(),
  revision: rev,
  router: z.string().max(640).optional(),
  autoModel: z.string().min(1).max(640).optional(),
  translation: z.string().max(500),
  title: z.string().max(500),
  speech: z.object({
    provider: z.string().max(150),
    endpoint: z.union([endpoint, z.literal("")]),
    model: z.string().max(160),
    voice: z.string().max(100),
    language: z.string().max(100),
    key: key.optional(),
    remove: z.boolean().optional(),
  }),
  search: z.object({
    tavily: key.optional(),
    firecrawl: key.optional(),
    removeTavily: z.boolean().optional(),
    removeFirecrawl: z.boolean().optional(),
  }),
});
function connectionChanged(a: Provider, b: Provider) {
  const settings = (p: Provider) => [
    p.protocol,
    p.endpoint,
    p.imageEndpoint,
    p.apiKey,
    p.backupKeys ?? [],
    p.customHeaders ?? [],
    p.thinkingParameter,
  ];
  return JSON.stringify(settings(a)) !== JSON.stringify(settings(b));
}
export function registerProviders(app: FastifyInstance) {
  app.get("/api/admin/catalog", async (req) => {
    admin(req);
    return operatorCatalog();
  });
  const route = "/api/admin/providers/:id";
  for (const method of ["PUT", "DELETE"] as const)
    app.route({
      method,
      url: route,
      handler: async (req) => {
        const user = admin(req);
        const params = z.object({ id }).parse(req.params);
        const body = z
          .object({
            provider: spec.optional(),
            revision: rev,
            action: z.string().max(80).optional(),
            renamed: z.object({ from: label, to: label }).optional(),
          })
          .parse(req.body);
        await editConfig(async (saveConfig, tx) => {
          checkVersion(body.revision);
          const list = providers();
          const idx = list.findIndex((p) => p.id === params.id);
          const current = list[idx];
          if (method === "DELETE") {
            ensure(current, "渠道不存在", 404);
            list.splice(idx, 1);
          } else {
            ensure(body.provider && params.id === body.provider.id, "渠道标识不正确");
            const next = resolveSecrets(body.provider, current);
            ensure(!list.some((p) => p.id !== next.id && p.name === next.name), "渠道名称已存在");
            if (body.renamed) {
              const { from, to } = body.renamed;
              ensure(
                current?.models.some((m) => m.id === from) &&
                  !next.models.some((m) => m.id === from) &&
                  next.models.some((m) => m.id === to),
                "模型列表已变化，请刷新后重试",
                409,
              );
              const saved = facilities();
              if (saved.title === from || saved.translation === from || saved.router === from) {
                ensure(
                  next.enabled && next.models.some((m) => m.id === to && !m.image && m.published),
                  "对话辅助服务需要可用的文本模型",
                );
                saveConfig("facilities", {
                  ...saved,
                  router: saved.router === from ? to : saved.router,
                  title: saved.title === from ? to : saved.title,
                  translation: saved.translation === from ? to : saved.translation,
                });
              }
            }
            if (idx === -1) list.push(next);
            else list[idx] = next;
          }
          // Old messages and favorites outlive a channel rename or deletion.
          if (current) {
            const history = config<Record<string, string>>("model-aliases", {});
            const next = list.find((p) => p.id === current.id);
            const remaining = new Map(next?.models.map((m) => [m.id, m]));
            const checks = config<ModelChecks>("model-checks", {});
            const changedRoute = !next || connectionChanged(current, next);
            if (changedRoute) {
              const connections = config<Record<string, CheckStamp>>("provider-checks", {});
              if (Object.hasOwn(connections, current.id)) {
                delete connections[current.id];
                saveConfig("provider-checks", connections);
              }
            }
            let stale = false;
            let changed = false;
            for (const m of current.models) {
              const replacement = remaining.get(
                body.renamed?.from === m.id ? body.renamed.to : m.id,
              );
              if (
                checks[m.id] &&
                (changedRoute ||
                  !remaining.has(m.id) ||
                  !!m.image !== !!replacement?.image ||
                  m.maxOutput !== replacement?.maxOutput)
              ) {
                delete checks[m.id];
                stale = true;
              }
              const prior = modelIdentity(m).id;
              const after = replacement ? modelIdentity(replacement).id : prior;
              if (!remaining.has(m.id)) {
                history[m.id] = after;
                changed = true;
              }
              if (prior !== after) {
                history[prior] = after;
                changed = true;
              }
            }
            if (stale) saveConfig("model-checks", checks);
            if (changed) saveConfig("model-aliases", history);
          }
          saveConfig("providers", list);
          await audit(
            user.id,
            body.action || "更新服务商",
            body.provider?.name || current?.name,
            tx,
          );
        });
        return operatorCatalog();
      },
    });
  app.post(route + "/check", async (req, reply) => {
    admin(req);
    const { id: pid } = z.object({ id }).parse(req.params);
    const body = z
      .object({
        model: label.optional(),
        mode: z.enum(["chat", "tools", "image"]).optional(),
        list: z.boolean().optional(),
      })
      .parse(req.body);
    const saved = providers().find((p) => p.id === pid);
    ensure(saved, "渠道不存在", 404);
    const version = revision("providers");
    const begin = Date.now();
    const client = clientSignal(req, reply);
    if (!body.model) {
      ensure(!body.mode, "请先选择要测试的模型");
      const signal = AbortSignal.any([client, AbortSignal.timeout(45000)]);
      let ids: string[] | undefined;
      let error: string | undefined;
      try {
        ids = await discover(saved, signal);
      } catch (e) {
        error = publicError(e);
      }
      client.throwIfAborted();
      const time = Date.now();
      const stamp: CheckStamp = { ok: !error, time, latency: time - begin, error };
      await editConfig((saveConfig) => {
        checkVersion(version);
        const checks = config<Record<string, CheckStamp>>("provider-checks", {});
        saveConfig("provider-checks", { ...checks, [pid]: stamp });
      });
      return { latency: stamp.latency, stamp, ids: body.list ? ids : undefined, mode: "list" };
    }
    // Never send a probe to a caller-supplied URL or fall back to a different
    // provider. Each result belongs to this exact saved connection.
    const model = saved.models.find((m) => m.id === body.model);
    ensure(model, "模型不存在", 404);
    const mode = body.mode ?? "chat";
    ensure(!!model.image === (mode === "image"), "测试类型与模型能力不匹配");
    const signal = AbortSignal.any([client, AbortSignal.timeout(180000)]);
    let error: string | undefined;
    try {
      await verifyModel({ provider: saved, model }, mode, signal);
    } catch (e) {
      client.throwIfAborted();
      error = publicError(e);
    }
    client.throwIfAborted();
    const time = Date.now();
    const stamp: CheckStamp = { time, latency: time - begin, ok: !error, error };
    await editConfig((saveConfig) => {
      checkVersion(version);
      const checks = config<ModelChecks>("model-checks", {});
      checks[model.id] = { ...checks[model.id], [mode]: stamp };
      saveConfig("model-checks", checks);
    });
    return { latency: stamp.latency, mode, stamp };
  });
  app.put("/api/admin/services", async (req) => {
    const user = admin(req);
    const {
      translation,
      title,
      speech,
      search,
      analysis,
      keyPools,
      router,
      autoModel,
      revision: r,
    } = serviceFields.parse(req.body);
    await editConfig(async (saveConfig, tx) => {
      checkVersion(r, "facilities");
      const old = facilities();
      const sameEndpoint = old.speech.endpoint === speech.endpoint;
      const nextKey = resolvePool(
        old.speech.key,
        keyPools?.speech,
        speech.remove ? "" : speech.key || old.speech.key,
        sameEndpoint || (!keyPools?.speech && !!speech.key),
      );
      ensure(
        !nextKey || (speech.endpoint && speech.model && speech.voice),
        "请填写语音地址、模型和音色",
      );
      if (router && router !== "off" && router !== old.router) {
        const model = directory().pools.get(publicModelId(router))?.model;
        ensure(
          model && !model.image && !/auto[- ]review/i.test(model.name),
          "请选择已发布的文本模型用于意图判断",
        );
      }
      if (autoModel) {
        const model = directory().pools.get(autoModel)?.model;
        ensure(
          model && !model.image && !/auto[- ]review/i.test(model.name),
          "Auto 需要已发布的对话模型",
        );
      }
      const settings: Facilities = {
        autoModel: autoModel ?? old.autoModel,
        router: router ?? old.router,
        translation,
        title,
        analysis: resolvePool(
          old.analysis,
          keyPools?.analysis,
          analysis?.remove ? "" : analysis?.key || old.analysis,
        ),
        speech: {
          provider: speech.provider,
          model: speech.model,
          endpoint: speech.endpoint,
          language: speech.language,
          voice: speech.voice,
          key: nextKey,
        },
        search: {
          tavily: resolvePool(
            old.search.tavily,
            keyPools?.tavily,
            search.removeTavily ? "" : search.tavily || old.search.tavily,
          ),
          firecrawl: resolvePool(
            old.search.firecrawl,
            keyPools?.firecrawl,
            search.removeFirecrawl ? "" : search.firecrawl || old.search.firecrawl,
          ),
        },
      };
      saveConfig("facilities", settings);
      await audit(user.id, "更新系统服务", "对话辅助、朗读和联网搜索", tx);
    });
    return operatorCatalog();
  });
}
