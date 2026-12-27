import { splitKeys } from "../../../shared/keys";
import { manufacturers, modelIdentity, type ManufacturerId } from "../../../shared/model-identity";
import { errorText } from "@/lib/api";
import { validEndpoint } from "../../../shared/endpoint";
import { useEffect, useState } from "react";
import {
  Check,
  CheckCheck,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { IconButton, ModalFrame, Picker, Toggle } from "@/components/ui/Controls";
import { ProviderMark } from "@/components/ui/Identity";
import { BadgeText } from "@/components/studio/Elements";
import { FilterInput } from "@/components/studio/SplitView";
import {
  channelTemplates,
  endpointPreviewFor,
  inferModelSpec,
  protocols,
  type ChannelTemplate,
  type DiscoveredModel,
  type HostedModel,
  type Protocol,
  type Provider,
} from "@/data/providers";
import { checkProvider, removeModel, updateProvider, useProviders } from "@/stores/providers";
import { uid } from "@/lib/id";
import { ui } from "@/stores/ui";

const channelTags = ["官方直连", "聚合中转", "国内直连", "本地推理", "高速备用", "自定义渠道"];

function parseBulkModels(
  raw: string,
  provider: Pick<Provider, "id" | "name" | "logo" | "color" | "enabled">,
  publishNow: boolean,
) {
  const tokens = raw
    .split(/[\n,，]+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const results: HostedModel[] = [];
  for (const token of tokens) {
    const [left, right] = token.includes("=") ? token.split("=", 2) : ["", token];
    const remoteId = (right ?? left).trim();
    if (!remoteId || seen.has(remoteId)) continue;
    seen.add(remoteId);
    const spec = inferModelSpec(remoteId);
    results.push({
      id: provider.id + "/" + remoteId,
      remoteId,
      name: left.trim() || spec.name,
      family: provider.name,
      context: spec.context,
      features: spec.features,
      logo: provider.logo,
      color: provider.color,
      published: publishNow && provider.enabled,
      description: "由管理员接入的 " + provider.name + " 模型。",
    });
  }
  return results;
}

export function NewProvider({ close }: { close: () => void }) {
  const [templateId, setTemplateId] = useState<string>("");
  const [name, setName] = useState("");
  const [protocol, setProtocol] = useState<Protocol>("openai");
  const [endpoint, setEndpoint] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [channelTag, setChannelTag] = useState("自定义渠道");
  const [logo, setLogo] = useState("custom");
  const [color, setColor] = useState<string | undefined>("#2563eb");
  const [initialModels, setInitialModels] = useState("");
  const providers = useProviders((s) => s.channels);
  const exists = providers.some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  const hasKey = !!apiKey.trim();
  const ok = name.trim() && !exists && validEndpoint(endpoint);

  function applyTemplate(tpl: ChannelTemplate) {
    setTemplateId(tpl.id);
    setProtocol(tpl.protocol);
    setEndpoint(tpl.endpoint);
    setChannelTag(tpl.channelTag);
    setLogo(tpl.logo);
    setColor(tpl.color);
    if (!name.trim() || name === channelTemplates.find((c) => c.id === templateId)?.name)
      setName(tpl.name);
    if (endpoint !== tpl.endpoint) setApiKey("");
  }

  async function submit() {
    if (!ok) return;
    const id = uid();
    const enabled = hasKey || protocol === "ollama";
    const parsedModels = parseBulkModels(
      initialModels,
      { id, name: name.trim(), logo, color, enabled },
      true,
    );
    if (
      !(await updateProvider(
        {
          id,
          name: name.trim(),
          protocol,
          endpoint: endpoint.trim(),
          credential: hasKey,
          apiKey: apiKey.trim(),
          backupKeys: [],
          channelTag,
          priority: 7,
          weight: 100,
          rpmLimit: protocol === "ollama" ? 0 : 120,
          customHeaders: [],
          enabled,
          latency: null,
          logo,
          color,
          isCustom: true,
          models: parsedModels,
        },
        "添加提供商",
        parsedModels.length ? parsedModels.length + " 个初始模型" : undefined,
      ))
    )
      return;
    toast.success(
      parsedModels.length
        ? "已添加渠道 " + name.trim() + "，并导入 " + parsedModels.length + " 个模型"
        : "已添加 " + name.trim() + "，现在可以配置模型",
    );
    close();
  }

  const previewUrl = endpointPreviewFor(endpoint, protocol);
  const previewCount = parseBulkModels(
    initialModels,
    { id: "", name, logo, color, enabled: false },
    false,
  ).length;

  return (
    <ModalFrame title="新增上游渠道" onClose={close} wide>
      <form
        className="stack modal-body provider-form"
        onSubmit={async (e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="channel-templates">
          <div className="row spread">
            <span className="tpl-heading">快速选择渠道模板</span>
            <span className="caption">选择模板填入接口协议与地址，建好渠道后可拉取模型</span>
          </div>
          <div className="template-grid">
            {channelTemplates.map((tpl) => (
              <button
                type="button"
                key={tpl.id}
                aria-pressed={templateId === tpl.id}
                className="template-chip"
                onClick={() => applyTemplate(tpl)}
              >
                <span className="tpl-mark">
                  <ProviderMark logo={tpl.logo} color={tpl.color} size={18} />
                </span>
                <span className="tpl-text">
                  <strong className="truncate">{tpl.name}</strong>
                  <small>{tpl.badge}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="form-two-col">
          <label>
            显示名称
            <input
              className="field"
              placeholder="例如，团队网关"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={36}
            />
            {exists && <span className="caption danger">该名称已被使用</span>}
          </label>
          <div className="joined-field">
            渠道分组
            <Picker
              label="渠道分组"
              items={channelTags.map((t) => [t, t])}
              value={channelTag}
              onChange={setChannelTag}
            />
          </div>
        </div>

        <div className="form-proto-url">
          <div className="joined-field">
            接口协议
            <Picker label="接口协议" items={protocols} value={protocol} onChange={setProtocol} />
          </div>
          <label>
            接口地址（Base URL）
            <input
              type="url"
              className="field latin"
              placeholder="https://gateway.example.com/v1"
              value={endpoint}
              spellCheck={false}
              onChange={(e) => setEndpoint(e.target.value)}
            />
            {endpoint && !validEndpoint(endpoint) ? (
              <span className="caption danger">请输入不含凭据和参数的 HTTP 或 HTTPS 地址</span>
            ) : (
              previewUrl && (
                <span className="caption endpoint-preview-inline">POST {previewUrl}</span>
              )
            )}
          </label>
        </div>

        {protocol !== "ollama" && (
          <div className="joined-field">
            <div className="row spread">
              <span>API 密钥（API Key）</span>
            </div>
            <div className="row field key-input-wrap">
              <KeyRound size={15} className="muted" />
              <input
                type={showKey ? "text" : "password"}
                className="flex-one latin"
                placeholder="粘贴 API 密钥，留空可稍后配置"
                value={apiKey}
                onPaste={(event) => {
                  const values = splitKeys(event.clipboardData.getData("text"));
                  if (values.length > 1) {
                    event.preventDefault();
                    setApiKey(values.join(","));
                  }
                }}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => {
                  setApiKey(e.target.value);
                }}
              />
              <IconButton
                type="button"
                size={15}
                icon={showKey ? EyeOff : Eye}
                label={showKey ? "隐藏密钥" : "显示密钥"}
                onClick={() => setShowKey(!showKey)}
              />
            </div>
          </div>
        )}

        <label>
          <span className="row spread">
            <span>初始可用模型（可选）</span>
            {previewCount > 0 && <BadgeText tone="blue">将导入 {previewCount} 个模型</BadgeText>}
          </span>
          <textarea
            className="field latin"
            rows={3}
            placeholder={
              "每行一个模型 ID 或用逗号分隔，例如：gpt-5.2、claude-sonnet-4-5\n支持别名映射：旗舰模型=openai/gpt-5.2"
            }
            value={initialModels}
            onChange={(e) => setInitialModels(e.target.value)}
          />
        </label>

        <span className="caption">
          密钥在服务端加密保存。创建后可以拉取上游模型或继续编辑渠道。
        </span>
        <div className="row form-actions">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={!ok}>
            添加提供商
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function ModelDiscoveryModal({
  provider,
  close,
}: {
  provider: Provider;
  close: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [capFilter, setCapFilter] = useState("all");
  const [catalog, setCatalog] = useState<DiscoveredModel[]>([]);
  const existingIds = new Set(provider.models.map((m) => m.remoteId));
  const [selected, setSelected] = useState<string[]>([]);
  const [retry, refresh] = useState(0);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const cancel = new AbortController();
    checkProvider(provider, true, cancel.signal)
      .then(({ ids }) => {
        if (!cancel.signal.aborted) setCatalog((ids ?? []).map(inferModelSpec));
      })
      .catch((e) => {
        if (!cancel.signal.aborted) setProblem(errorText(e));
      })
      .finally(() => {
        if (!cancel.signal.aborted) setLoading(false);
      });
    return () => cancel.abort();
  }, [provider, retry]);

  const filtered = catalog.filter((m) => {
    const matchQ = (m.name + " " + m.remoteId + " " + m.features.join(" "))
      .toLowerCase()
      .includes(query.trim().toLowerCase());
    if (!matchQ) return false;
    if (capFilter === "all") return true;
    return m.features.includes(capFilter);
  });

  function toggleOne(remoteId: string) {
    setSelected((cur) =>
      cur.includes(remoteId) ? cur.filter((id) => id !== remoteId) : [...cur, remoteId],
    );
  }

  async function apply(publishNow: boolean) {
    const toAdd: HostedModel[] = catalog
      .filter((item) => selected.includes(item.remoteId) && !existingIds.has(item.remoteId))
      .map((item: DiscoveredModel) => ({
        id: provider.id + "/" + item.remoteId,
        remoteId: item.remoteId,
        name: item.name,
        family: provider.name,
        context: item.context,
        features: item.features,
        logo: provider.logo,
        color: provider.color,
        published: publishNow && provider.enabled,
        description: "从 " + provider.name + " 自动拉取的对话模型。",
      }));
    if (!toAdd.length) {
      toast("所选模型均已在列表中");
      close();
      return;
    }
    if (
      await updateProvider(
        { ...provider, models: [...toAdd, ...provider.models] },
        "拉取模型",
        "导入 " + toAdd.length + " 个模型",
      )
    ) {
      toast.success(
        "已从 " +
          provider.name +
          " 导入 " +
          toAdd.length +
          " 个模型" +
          (publishNow && provider.enabled ? "并发布" : ""),
      );
      close();
    }
  }

  const newSelectedCount = selected.filter((id) => !existingIds.has(id)).length;

  return (
    <ModalFrame title={"从渠道拉取可用模型 · " + provider.name} onClose={close} wide>
      <div className="modal-body stack discovery-body">
        <div className="discovery-endpoint row spread">
          <code className="truncate">
            GET {provider.endpoint.replace(/\/+$/, "")}
            {provider.protocol === "ollama" ? "/api/tags" : "/models"}
          </code>
          <button
            type="button"
            className="plain-btn sm-action"
            onClick={() => {
              setLoading(true);
              setProblem("");
              setSelected([]);
              refresh((n) => n + 1);
            }}
          >
            <RefreshCw size={13} className={loading ? "spin" : ""} />
            重新拉取
          </button>
        </div>

        {problem ? (
          <div className="empty">{problem}</div>
        ) : loading ? (
          <div className="discovery-loading">
            <LoaderCircle size={24} className="spin" />
            <strong>正在从上游接口获取模型清单…</strong>
            <span className="caption">{provider.name}</span>
          </div>
        ) : (
          <>
            <div className="row discovery-toolbar">
              <FilterInput label="搜索模型名称或 ID" value={query} change={setQuery} />
              <div className="filter-line">
                {[
                  ["all", "全部"],

                  ["绘图", "绘图"],
                  ["视觉", "视觉"],
                  ["推理", "推理"],
                  ["工具", "工具"],
                ].map(([id, label]) => (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={capFilter === id}
                    onClick={() => setCapFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="row spread discovery-subbar">
              <span className="caption">
                共发现 {catalog.length} 个 · 重合{" "}
                {catalog.filter((m) => existingIds.has(m.remoteId)).length} 个 · 新选{" "}
                <b>{newSelectedCount}</b> 个
              </span>
              <div className="row">
                <button
                  type="button"
                  className="plain-btn sm-action"
                  onClick={() =>
                    setSelected(
                      filtered.filter((m) => !existingIds.has(m.remoteId)).map((m) => m.remoteId),
                    )
                  }
                >
                  <CheckCheck size={13} />
                  全选当前
                </button>
                <button
                  type="button"
                  className="plain-btn sm-action"
                  onClick={() => setSelected([])}
                >
                  清空
                </button>
              </div>
            </div>

            <div className="discovery-list">
              {filtered.map((item) => {
                const exists = existingIds.has(item.remoteId);
                const checked = exists || selected.includes(item.remoteId);
                return (
                  <div
                    key={item.remoteId}
                    className={"discovery-row row" + (exists ? " is-existing" : "")}
                  >
                    <ProviderMark logo={provider.logo} color={provider.color} size={22} />
                    <div className="flex-one">
                      <div className="row">
                        <strong className="latin">{item.name}</strong>
                        {exists && <BadgeText tone="success">已添加</BadgeText>}
                      </div>
                      <div className="caption latin">{item.remoteId}</div>
                    </div>
                    <div className="discovery-meta row">
                      <span className="cap-pill">{item.context}K</span>
                      {item.features.map((f) => (
                        <span key={f} className={"cap-pill cap-" + f}>
                          {f}
                        </span>
                      ))}
                    </div>
                    <Toggle
                      label={"选择 " + item.remoteId}
                      value={checked}
                      disabled={exists}
                      onChange={() => toggleOne(item.remoteId)}
                    />
                  </div>
                );
              })}
              {!filtered.length && <div className="empty">没有匹配的模型</div>}
            </div>
          </>
        )}
      </div>
      <footer className="modal-footer discovery-footer">
        <button type="button" className="btn" onClick={close}>
          取消
        </button>
        <button
          type="button"
          className="btn"
          disabled={loading || !newSelectedCount}
          onClick={() => apply(false)}
        >
          导入为未发布
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={loading || !newSelectedCount}
          onClick={() => apply(true)}
        >
          <Download size={15} />
          导入并发布 ({newSelectedCount})
        </button>
      </footer>
    </ModalFrame>
  );
}

export function BulkImportModelsModal({
  provider,
  close,
}: {
  provider: Provider;
  close: () => void;
}) {
  const [raw, setRaw] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const existingIds = new Set(provider.models.map((m) => m.remoteId));
  const parsed = parseBulkModels(raw, provider, publishNow).filter(
    (m) => !existingIds.has(m.remoteId),
  );

  async function submit() {
    if (!parsed.length) return;
    if (
      await updateProvider(
        { ...provider, models: [...parsed, ...provider.models] },
        "批量导入模型",
        parsed.length + " 个模型",
      )
    ) {
      toast.success("已批量添加 " + parsed.length + " 个模型");
      close();
    }
  }

  return (
    <ModalFrame title={"批量添加模型 · " + provider.name} onClose={close}>
      <form
        className="stack modal-body provider-form"
        onSubmit={async (e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label>
          模型 ID 列表
          <textarea
            className="field latin"
            rows={6}
            autoFocus
            placeholder={
              "每行输入一个模型 ID，或用逗号分隔：\ngpt-5.2\nclaude-sonnet-4-5\ndeepseek-r1\n支持别名映射：深度推理=deepseek-reasoner"
            }
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        </label>
        <div className="row spread">
          <div>
            <strong style={{ fontSize: 13 }}>导入后立即发布</strong>
            <p className="caption">系统会自动识别上下文长度与视觉/工具/推理能力</p>
          </div>
          <Toggle label="导入后立即发布" value={publishNow} onChange={setPublishNow} />
        </div>
        {parsed.length > 0 && (
          <div className="bulk-preview">
            <div className="caption row spread">
              <span>预览将新增的模型</span>
              <b>{parsed.length} 项</b>
            </div>
            <div className="bulk-chips">
              {parsed.slice(0, 12).map((m) => (
                <span key={m.remoteId} className="bulk-chip">
                  <b>{m.name}</b>
                  <small>{m.context}K</small>
                </span>
              ))}
              {parsed.length > 12 && <span className="caption">+{parsed.length - 12} 更多</span>}
            </div>
          </div>
        )}
        <div className="row form-actions">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={!parsed.length}>
            <Layers size={15} />
            确认导入 ({parsed.length})
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function ModelEditor({
  provider,
  original,
  close,
}: {
  provider: Provider;
  original?: HostedModel;
  close: () => void;
}) {
  const [name, setName] = useState(original?.name ?? "");
  const [remoteId, setId] = useState(original?.remoteId ?? "");
  const [manufacturer, setManufacturer] = useState<ManufacturerId | undefined>(
    original?.manufacturer,
  );
  const identity = modelIdentity({
    remoteId,
    name,
    manufacturer,
    logo: original?.logo ?? provider.logo,
  });
  const [context, setContext] = useState(String(original?.context ?? 128));
  const [maxOutput, setMaxOutput] = useState(String(original?.maxOutput ?? 16384));
  const [features, setFeatures] = useState(original?.features ?? ["工具", "推理"]);
  const [tags, setTags] = useState(original?.tags ?? []);
  const exists = provider.models.some(
    (m) => m.remoteId === remoteId.trim() && m.id !== original?.id,
  );
  const ok =
    name.trim() &&
    remoteId.trim() &&
    !exists &&
    Number.isInteger(+context) &&
    +context > 0 &&
    +context <= 100000 &&
    Number.isInteger(+maxOutput) &&
    +maxOutput > 0 &&
    +maxOutput <= 10000000;
  return (
    <ModalFrame
      title={(original ? "编辑模型" : "添加模型") + " · " + provider.name}
      onClose={close}
    >
      <form
        className="stack modal-body provider-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          const model: HostedModel = {
            id: provider.id + "/" + remoteId.trim(),
            manufacturer,
            image: features.includes("绘图"),
            remoteId: remoteId.trim(),
            family: provider.name,
            name: name.trim(),
            context: Number(context),
            maxOutput: Number(maxOutput),
            features,
            tags,
            logo: original?.logo ?? provider.logo,
            color: original?.color ?? provider.color,
            published: original?.published ?? provider.enabled,
            description: original?.description ?? "由管理员添加的 " + provider.name + " 对话模型。",
          };
          const models = original
            ? provider.models.map((m) => (m.id === original.id ? model : m))
            : [model, ...provider.models];
          if (
            !(await updateProvider(
              { ...provider, models },
              original ? "更新模型" : "添加模型",
              model.name,
              original && original.id !== model.id
                ? { from: original.id, to: model.id }
                : undefined,
            ))
          )
            return;
          toast.success(
            original
              ? "模型配置已更新"
              : provider.enabled
                ? "模型已发布到工作台"
                : "请启用提供商后再发布模型",
          );
          close();
        }}
      >
        <label>
          模型 ID
          <input
            className="field latin"
            placeholder="例如，example-chat"
            value={remoteId}
            onChange={(e) => setId(e.target.value)}
            maxLength={80}
          />
          {exists && <span className="danger caption">该服务商已有同名 ID</span>}
        </label>
        <label>
          显示名称
          <input
            className="field"
            placeholder="模型选择器中的名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
          />
        </label>
        <div className="manufacturer-field">
          <div className="row">
            <b>模型厂商</b>
            <Picker
              label="模型厂商"
              value={manufacturer ?? "auto"}
              onChange={(v) => setManufacturer(manufacturers.find((b) => b.id === v)?.id)}
              items={[["auto", "自动识别"], ...manufacturers.map((b) => [b.id, b.name] as const)]}
            />
          </div>
          <span className="caption">
            {name.trim() && (
              <strong>
                {identity.brand.name} · {identity.name}{" "}
              </strong>
            )}
            同厂商的同名模型合并展示，按渠道优先级调用。
          </span>
        </div>
        <div className="rate-fields">
          <label>
            上下文窗口（K）
            <input
              type="number"
              className="field"
              min={1}
              max={100000}
              value={context}
              onChange={(e) => setContext(e.target.value)}
            />
          </label>
          <label>
            最大输出（Token）
            <input
              type="number"
              className="field"
              min={1}
              max={10000000}
              value={maxOutput}
              onChange={(e) => setMaxOutput(e.target.value)}
            />
          </label>
        </div>
        <div className="joined-field">
          模型能力
          <div className="row">
            {["工具", "视觉", "推理", "绘图"].map((f) => (
              <button
                type="button"
                className="btn"
                key={f}
                aria-pressed={features.includes(f)}
                onClick={() =>
                  setFeatures(
                    features.includes(f) ? features.filter((t) => t !== f) : [...features, f],
                  )
                }
              >
                {features.includes(f) && <Check />}
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="joined-field">
          展示标签（可选）
          <div className="row" style={{ flexWrap: "wrap" }}>
            {["推荐", "高速", "长文本", "多语言"].map((t) => (
              <button
                type="button"
                className="btn sm"
                key={t}
                aria-pressed={tags.includes(t)}
                onClick={() =>
                  setTags(tags.includes(t) ? tags.filter((item) => item !== t) : [...tags, t])
                }
              >
                {tags.includes(t) && <Check size={12} />}
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="row form-actions">
          {original && (
            <button
              type="button"
              className="btn danger"
              style={{ marginRight: "auto" }}
              onClick={() =>
                ui.show({
                  type: "confirm",
                  title: "移除模型「" + original.name + "」？",
                  detail: "将从当前渠道中移除该模型配置。",
                  action: "移除模型",
                  onConfirm: async () => {
                    if (await removeModel(provider, original.id)) close();
                  },
                })
              }
            >
              <Trash2 size={14} />
              移除
            </button>
          )}
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button type="submit" className="btn primary" disabled={!ok}>
            {original ? "保存更改" : provider.enabled ? "添加并发布" : "添加模型"}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
