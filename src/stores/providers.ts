import type { CheckMode, CheckStamp } from "../../shared/model-checks";
import { toast } from "sonner";
import type { ModelGroup } from "../../shared/model-identity";
import type { Provider } from "@/data/providers";
import type { ChatOptions } from "@/lib/types";
import { replaceModels } from "@/data/catalog";
import { api, ApiError, warn, type Catalog } from "@/lib/api";
import { setPrefs, useSettings } from "./settings";
import { useChat } from "./chat";

import { availableModels, useProviders, type Registry } from "./registry";
export { useProviders, useAvailableModels } from "./registry";

export const selectProvider = (selectedId: string) => useProviders.setState({ selectedId });

function applyCatalog(next: Registry, admin = false) {
  let available = availableModels(next);
  if (admin && !available.length) {
    // A global change takes precedence over one person's hidden providers.
    next = { ...next, hidden: [], excluded: [] };
    available = availableModels(next);
  }
  if (!admin && !available.length) {
    toast.error("请至少保留一个可用模型");
    return false;
  }
  replaceModels(next.providers.flatMap((p) => p.models));
  useProviders.setState(next);
  const prefs = useSettings.getState();
  const isAvailable = (id: string) => available.some((m) => m.id === id);
  const fallback = isAvailable(prefs.defaultModel)
    ? prefs.defaultModel
    : (available.find((m) => !m.image)?.id ?? available[0]?.id ?? "");
  if (prefs.defaultModel !== fallback) setPrefs({ defaultModel: fallback });
  const reconcile = (options: ChatOptions) => {
    const modelId = options.autoModel
      ? next.facilities.autoModel || fallback
      : isAvailable(options.modelId)
        ? options.modelId
        : fallback;
    return options.modelId === modelId ? options : { ...options, modelId };
  };
  useChat.setState((s) => ({
    threads: s.threads.map((t) => {
      const options = reconcile(t.options);
      return options === t.options ? t : { ...t, options };
    }),
    newOptions: reconcile(s.newOptions),
  }));
  return true;
}

export function chooseProvider(provider: ModelGroup, show: boolean) {
  const state = useProviders.getState();
  const hidden = show
    ? state.hidden.filter((id) => id !== provider.id)
    : [...state.hidden, provider.id];
  const ids = provider.models.map((m) => m.id);
  const excluded =
    show && ids.every((id) => state.excluded.includes(id))
      ? state.excluded.filter((id) => !ids.includes(id))
      : state.excluded;
  return applyCatalog({ ...state, hidden, excluded });
}
export function chooseModel(provider: ModelGroup, id: string, show: boolean) {
  const state = useProviders.getState();
  const excluded = show ? state.excluded.filter((item) => item !== id) : [...state.excluded, id];
  const hidden = state.hidden.filter((item) => item !== provider.id);
  if (!show && provider.models.every((m) => excluded.includes(m.id))) hidden.push(provider.id);
  return applyCatalog({ ...state, hidden, excluded });
}

export function hydrateCatalog(catalog: Catalog, select?: string) {
  const s = useProviders.getState();
  const target = select ?? s.selectedId;
  const channels = catalog.channels ?? [];
  return applyCatalog(
    {
      ...s,
      ...catalog,
      channels,
      routes: catalog.routes ?? {},
      checks: catalog.checks ?? {},
      adminLoaded: !!catalog.channels,
      bindings: catalog.bindings,
      selectedId: channels.some((p) => p.id === target) ? target : (channels[0]?.id ?? ""),
    },
    true,
  );
}
export async function updateProvider(
  provider: Provider,
  action: string,
  detail?: string,
  renamed?: { from: string; to: string },
) {
  const { revision } = useProviders.getState();
  try {
    const data = await api<Catalog>("admin/providers/" + encodeURIComponent(provider.id), "PUT", {
      provider,
      action,
      detail,
      renamed,
      revision,
    });
    return hydrateCatalog(data, provider.id);
  } catch (error) {
    warn(error);
    return false;
  }
}
export async function publish(provider: Provider, id: string, show: boolean) {
  const model = provider.models.find((m) => m.id === id);
  if (!model) return;
  const ok = await updateProvider(
    {
      ...provider,
      models: provider.models.map((m) => (m.id === id ? { ...m, published: show } : m)),
    },
    show ? "发布模型" : "下架模型",
  );
  if (ok) toast.success(model.name + (show ? " 已发布" : " 已下架"));
}
export async function removeProvider(id: string) {
  try {
    const data = await api<Catalog>("admin/providers/" + encodeURIComponent(id), "DELETE", {
      revision: useProviders.getState().revision,
    });
    hydrateCatalog(data);
    toast.success("已移除渠道");
    return true;
  } catch (error) {
    warn(error);
    return false;
  }
}
export async function removeModel(provider: Provider, modelId: string) {
  const ok = await updateProvider(
    { ...provider, models: provider.models.filter((m) => m.id !== modelId) },
    "移除模型",
  );
  if (ok) toast.success("已移除模型");
  return ok;
}
export async function checkProvider(provider: Provider, list = false, signal?: AbortSignal) {
  const result = await api<{ latency: number; stamp: CheckStamp; mode: "list"; ids?: string[] }>(
    "admin/providers/" + encodeURIComponent(provider.id) + "/check",
    "POST",
    { list },
    signal,
  );
  if (!list)
    useProviders.setState((s) => ({
      channels: s.channels.map((p) =>
        p.id === provider.id
          ? { ...p, latency: result.stamp.ok ? result.latency : null, connection: result.stamp }
          : p,
      ),
    }));
  if (!result.stamp.ok) throw new ApiError(result.stamp.error || "无法读取模型列表", 502);
  return result;
}

export async function checkModel(providerId: string, model: string, mode: CheckMode) {
  const { stamp } = await api<{ stamp: CheckStamp }>(
    "admin/providers/" + encodeURIComponent(providerId) + "/check",
    "POST",
    { model, mode },
  );
  useProviders.setState((s) => ({
    checks: { ...s.checks, [model]: { ...s.checks[model], [mode]: stamp } },
  }));
  return stamp;
}
