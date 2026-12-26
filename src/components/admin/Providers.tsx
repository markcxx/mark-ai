import { ModelCheckMenu, CheckSummary } from "./ModelChecks";
import { matchesModel } from "@/lib/model-search";
import { warn } from "@/lib/api";
import { useState } from "react";
import {
  Activity,
  ArrowDownAZ,
  ArrowUpDown,
  Boxes,
  Atom,
  Check,
  ChevronDown,
  Copy,
  CopyPlus,
  Download,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  LoaderCircle,
  PenLine,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unplug,
  Wrench,
} from "lucide-react";
import { useStudio } from "@/stores/studio";
import { toast } from "sonner";
import {
  endpointPreviewFor,
  protocols,
  type CustomHeader,
  type HostedModel,
  type Provider,
} from "@/data/providers";
import {
  publish,
  removeModel,
  removeProvider,
  checkProvider,
  selectProvider,
  updateProvider,
  useProviders,
} from "@/stores/providers";
import { copy } from "@/lib/actions";
import { uid } from "@/lib/id";
import { ui } from "@/stores/ui";
import { Ellipsis, LockKeyhole, CheckCircle2, Unplug as Broken } from "lucide-react";
import { Menu, MenuItem, Hint, IconButton, Picker, Toggle } from "@/components/ui/Controls";
import { ProviderMark } from "@/components/ui/Identity";
import { BadgeText, Slider, TextTabs } from "@/components/studio/Elements";
import { FilterInput, SplitView } from "@/components/studio/SplitView";
import { validEndpoint } from "../../../shared/endpoint";
import {
  BulkImportModelsModal,
  ModelDiscoveryModal,
  ModelEditor,
  NewProvider,
} from "./ProviderDialogs";
import "@/styles/providers.css";

const channelTags = ["官方直连", "聚合中转", "国内直连", "本地推理", "高速备用", "自定义渠道"];

function ProviderList({
  current,
  close,
  create,
}: {
  current: Provider;
  close: () => void;
  create: () => void;
}) {
  const providers = useProviders((s) => s.channels);
  const [query, setQuery] = useState("");
  const [sorted, setSorted] = useState(false);
  const [scope, setScope] = useState<"all" | "active" | "custom">("all");
  const [pingingAll, setPingingAll] = useState(false);
  const list = providers.filter((p) => {
    if (scope === "active" && !p.enabled) return false;
    if (scope === "custom" && !p.isCustom && p.channelTag !== "聚合中转" && p.id !== "local")
      return false;
    return (
      [p.name, p.id, p.channelTag ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) || p.models.some((m) => matchesModel(m, query))
    );
  });
  if (sorted) list.sort((a, b) => a.name.localeCompare(b.name, "en"));

  async function pingAll() {
    if (pingingAll) return;
    setPingingAll(true);
    const queue = useProviders.getState().channels.filter((p) => p.enabled);
    const total = queue.length;
    const failed: string[] = [];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (queue.length) {
          const p = queue.shift()!;
          try {
            await checkProvider(p);
          } catch {
            failed.push(p.name);
          }
        }
      }),
    );
    setPingingAll(false);
    const stat = "可读取模型列表的渠道 " + (total - failed.length) + " / " + total;
    if (failed.length)
      toast.warning(stat, { description: "未通过或不支持列表接口 · " + failed.join("、") });
    else toast.success(stat);
  }
  return (
    <>
      <div className="row split-search">
        <FilterInput label="搜索渠道或模型" value={query} change={setQuery} />
        <IconButton label="添加提供商" icon={Plus} onClick={create} />
      </div>
      <div className="channel-rail-tabs row">
        {(
          [
            ["all", "全部"],
            ["active", "启用"],
            ["custom", "自建"],
          ] as const
        ).map(([id, text]) => (
          <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>
            {text}
          </button>
        ))}
        <button
          type="button"
          className="rail-ping-btn"
          disabled={pingingAll}
          onClick={pingAll}
          title="批量检测所有已启用渠道"
        >
          {pingingAll ? <LoaderCircle size={12} className="spin" /> : <Activity size={12} />}
          测活
        </button>
      </div>
      <div className="split-list">
        {[true, false].map((enabled) => {
          const group = list.filter((p) => p.enabled === enabled);
          return group.length ? (
            <section key={String(enabled)}>
              <h3 className="split-group row">
                {enabled ? "已启用" : "未启用"}
                <span>{group.length}</span>
                {group[0] === list.find((p) => p.enabled) || !list.some((p) => p.enabled) ? (
                  <IconButton
                    label={sorted ? "恢复默认排序" : "按名称排序"}
                    icon={sorted ? ArrowDownAZ : ArrowUpDown}
                    size={14}
                    onClick={() => setSorted(!sorted)}
                  />
                ) : null}
              </h3>
              {group.map((p) => {
                const liveCount = p.models.filter((m) => m.published).length;
                return (
                  <button
                    key={p.id}
                    className="row split-item channel-rail-item"
                    onClick={() => {
                      selectProvider(p.id);
                      close();
                    }}
                    aria-pressed={current.id === p.id}
                  >
                    <span className="provider-stamp">
                      <ProviderMark logo={p.logo} color={p.color} />
                    </span>
                    <span className="truncate latin channel-rail-name flex-one">{p.name}</span>
                    <span
                      className="channel-rail-count latin"
                      aria-label={"已发布 " + liveCount + " 个模型"}
                    >
                      {liveCount}
                    </span>
                    <i
                      className={"status-dot" + (p.enabled ? " online" : "")}
                      aria-label={p.enabled ? "已启用" : "已停用"}
                    />
                  </button>
                );
              })}
            </section>
          ) : null;
        })}
        {!list.length && (
          <div className="empty">
            未找到提供商
            <button className="link" onClick={create}>
              自定义接入
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function Connection({ provider: p }: { provider: Provider }) {
  const [value, edit] = useState(p.endpoint);
  const [name, rename] = useState(p.name);
  const [editing, setEditing] = useState(false);
  const [failure, failed] = useState(false);
  const [imageEndpoint, setImageEndpoint] = useState(p.imageEndpoint || "");
  const [protocol, choose] = useState(p.protocol);
  const [parameter, setParameter] = useState<NonNullable<Provider["thinkingParameter"]>>(
    p.thinkingParameter ?? "auto",
  );
  const [apiKey, setApiKey] = useState(p.apiKey ?? "");
  const [showKey, setShowKey] = useState(false);
  const [credential, setCredential] = useState(p.credential);
  const [backupKeys, setBackupKeys] = useState<string[]>(p.backupKeys ?? []);
  const [newBackupKey, setNewBackupKey] = useState("");
  const [showPool, setShowPool] = useState(false);
  const [customHeaders, setCustomHeaders] = useState<CustomHeader[]>(p.customHeaders ?? []);
  const [channelTag, setChannelTag] = useState(p.channelTag ?? "官方直连");
  const [priority, setPriority] = useState(p.priority ?? 6);
  const [weight, setWeight] = useState(p.weight ?? 100);
  const [rpmLimit, setRpmLimit] = useState(String(p.rpmLimit ?? 120));
  const [note, setNote] = useState(p.note ?? "");
  const [testing, setTesting] = useState(false);
  const [more, setMore] = useState(false);
  const [timeout, changeTimeout] = useState(p.timeout ?? "60");
  const [retries, changeRetries] = useState(p.retries ?? "2");

  const hasKey = credential || !!apiKey.trim();
  const dirty =
    name.trim() !== p.name ||
    imageEndpoint !== (p.imageEndpoint || "") ||
    value !== p.endpoint ||
    credential !== p.credential ||
    apiKey !== (p.apiKey ?? "") ||
    protocol !== p.protocol ||
    parameter !== (p.thinkingParameter ?? "auto") ||
    timeout !== (p.timeout ?? "60") ||
    retries !== (p.retries ?? "2") ||
    channelTag !== (p.channelTag ?? "官方直连") ||
    priority !== (p.priority ?? 6) ||
    weight !== (p.weight ?? 100) ||
    rpmLimit !== String(p.rpmLimit ?? 120) ||
    note !== (p.note ?? "") ||
    JSON.stringify(backupKeys) !== JSON.stringify(p.backupKeys ?? []) ||
    JSON.stringify(customHeaders) !== JSON.stringify(p.customHeaders ?? []);

  const valid =
    !!name.trim() &&
    validEndpoint(value) &&
    (!imageEndpoint.trim() || validEndpoint(imageEndpoint));
  const complete = hasKey || protocol === "ollama";

  const endpointFull = endpointPreviewFor(value, protocol);

  async function verify() {
    if (!valid || !complete || dirty) return;
    failed(false);
    setTesting(true);
    try {
      const result = await checkProvider(p);
      toast.success("已读取模型列表 · " + result.latency + " ms");
    } catch (error) {
      failed(true);
      warn(error);
    } finally {
      setTesting(false);
    }
  }

  async function save() {
    const cleanHeaders = customHeaders.filter((h) => h.key.trim());
    if (
      await updateProvider(
        {
          ...p,
          name: name.trim(),
          imageEndpoint: imageEndpoint.trim() || undefined,
          endpoint: value.trim(),
          protocol,
          thinkingParameter: protocol === "openai" ? parameter : undefined,
          credential: hasKey,
          apiKey: apiKey.trim(),
          backupKeys: backupKeys.filter((k) => k.trim()),
          customHeaders: cleanHeaders,
          channelTag,
          priority,
          weight,
          rpmLimit: Number(rpmLimit) || 0,
          note: note.trim(),
          timeout,
          retries,
          enabled: p.enabled && complete,
          latency: value !== p.endpoint || protocol !== p.protocol ? null : p.latency,
        },
        "更新渠道配置",
      )
    ) {
      rename(name.trim());
      setImageEndpoint(imageEndpoint.trim());
      setEditing(false);
      failed(false);
      edit(value.trim());
      setApiKey("");
      setCredential(hasKey);
      setShowKey(false);
      const next = useProviders.getState().channels.find((v) => v.id === p.id);
      setBackupKeys(next?.backupKeys ?? []);
      setCustomHeaders(next?.customHeaders ?? []);
      toast.success("渠道连接与策略配置已保存");
    }
  }

  function resetForm() {
    rename(p.name);
    setImageEndpoint(p.imageEndpoint || "");
    setEditing(false);
    edit(p.endpoint);
    setCredential(p.credential);
    setApiKey(p.apiKey ?? "");
    setBackupKeys(p.backupKeys ?? []);
    setCustomHeaders(p.customHeaders ?? []);
    setChannelTag(p.channelTag ?? "官方直连");
    setPriority(p.priority ?? 6);
    setWeight(p.weight ?? 100);
    setRpmLimit(String(p.rpmLimit ?? 120));
    setNote(p.note ?? "");
    choose(p.protocol);
    setParameter(p.thinkingParameter ?? "auto");
    changeTimeout(p.timeout ?? "60");
    changeRetries(p.retries ?? "2");
  }

  async function cloneChannel() {
    const copyId = uid();
    const cloned: Provider = {
      ...p,
      id: copyId,
      credential: false,
      apiKey: undefined,
      customHeaders: [],
      backupKeys: [],
      enabled: false,
      name: p.name + " 副本",
      isCustom: true,
      channelTag: "高速备用",
      latency: null,
      models: p.models.map((m) => ({ ...m, id: copyId + "/" + m.remoteId })),
    };
    if (await updateProvider(cloned, "克隆渠道", "来自 " + p.name)) {
      toast.success("已复制模型和策略，请为副本单独设置密钥");
    }
  }

  return (
    <>
      <header className="provider-identity row">
        <ProviderMark logo={p.logo} color={p.color} size={30} />
        {editing ? (
          <input
            className="field latin flex-one"
            aria-label="渠道名称"
            autoFocus
            maxLength={60}
            value={name}
            onChange={(event) => rename(event.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                rename(p.name);
                setEditing(false);
                e.stopPropagation();
              }
              if (e.key === "Enter" && !e.nativeEvent.isComposing && name.trim()) setEditing(false);
            }}
          />
        ) : (
          <h2 className="latin truncate">{name || p.name}</h2>
        )}
        <Menu align="start" trigger={<IconButton label="渠道操作" icon={Ellipsis} size={18} />}>
          <MenuItem icon={PenLine} onSelect={() => setEditing(true)}>
            重命名渠道
          </MenuItem>
          <MenuItem icon={CopyPlus} disabled={dirty} onSelect={cloneChannel}>
            克隆渠道
          </MenuItem>
          {p.isCustom && (
            <MenuItem
              icon={Trash2}
              danger
              onSelect={() =>
                ui.show({
                  type: "confirm",
                  title: "删除渠道「" + p.name + "」？",
                  detail: "将移除该渠道的连接配置和模型绑定，无法撤销。",
                  action: "删除渠道",
                  onConfirm: () => removeProvider(p.id),
                })
              }
            >
              删除渠道
            </MenuItem>
          )}
        </Menu>
        <div className="row channel-toggle">
          <span>{p.enabled ? "已启用" : "已停用"}</span>
          <Toggle
            label={"启用 " + p.name}
            value={p.enabled}
            disabled={testing || dirty}
            onChange={(enabled) => {
              if (enabled && (!complete || !valid)) {
                toast.error("请先配置地址和密钥并保存");
                return;
              }
              void updateProvider({ ...p, enabled }, enabled ? "启用提供商" : "停用提供商");
            }}
          />
        </div>
      </header>
      <section className="channel-config-section">
        <div className="channel-section-head row">
          <span className="channel-symbol">
            <Globe size={16} />
          </span>
          <h3>连接设置</h3>
          {dirty ? (
            <BadgeText tone="warning">未保存</BadgeText>
          ) : p.latency != null && !failure ? (
            <Hint
              label={
                p.connection &&
                "已读取模型列表 · " + new Date(p.connection.time).toLocaleString("zh-CN")
              }
            >
              <span className="caption row connection-pass" tabIndex={0}>
                <CheckCircle2 size={13} />
                列表 {p.latency} ms
              </span>
            </Hint>
          ) : failure || p.connection?.ok === false ? (
            <span className="caption row danger">
              <Broken size={13} />
              检测失败
            </span>
          ) : null}
          <button
            className="btn sm check-channel"
            disabled={testing || dirty || !complete || !valid}
            onClick={verify}
          >
            {testing ? <LoaderCircle className="spin" /> : <Activity />}
            {testing ? "检测中" : "检测连接"}
          </button>
        </div>
        <div className="provider-config">
          <div className="provider-pair">
            <div>
              <h3>接口协议</h3>
            </div>
            <Picker label="接口协议" value={protocol} items={protocols} onChange={choose} />
          </div>

          <div className="provider-pair">
            <div>
              <h3>
                接口地址 <small>Base URL</small>
              </h3>
            </div>
            <div className="stack endpoint-field-stack">
              <input
                className="field latin"
                aria-label="接口地址"
                value={value}
                spellCheck={false}
                onChange={(e) => edit(e.target.value)}
                autoComplete="off"
                placeholder="https://gateway.example.com/v1"
              />
              {!valid ? (
                <span className="caption danger">请输入不含凭据和参数的完整 HTTP/HTTPS 地址</span>
              ) : (
                endpointFull && (
                  <div className="endpoint-preview-bar row spread">
                    <span className="truncate latin">
                      <b>POST</b> {endpointFull}
                    </span>
                    <IconButton
                      size={13}
                      icon={Copy}
                      label="复制完整请求路径"
                      onClick={() => copy(endpointFull)}
                    />
                  </div>
                )
              )}
            </div>
          </div>

          <div className="provider-pair">
            <div>
              <h3>
                访问密钥 <small>API Key</small>
              </h3>
            </div>
            <div className="key-field">
              <div className="row field key-input-wrap">
                <KeyRound size={15} className="muted" />
                <input
                  type={showKey ? "text" : "password"}
                  aria-label="API 密钥"
                  className="flex-one latin"
                  placeholder={
                    credential
                      ? "••••••••••••••••"
                      : protocol === "ollama"
                        ? "本地 Ollama 无需密钥（若配置了反向代理鉴权可填写）"
                        : "sk-..."
                  }
                  value={apiKey}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    setCredential(p.credential || !!e.target.value.trim());
                  }}
                />
                <IconButton
                  size={14}
                  icon={showKey ? EyeOff : Eye}
                  label={showKey ? "隐藏密钥" : "显示密钥"}
                  onClick={() => setShowKey(!showKey)}
                  disabled={!apiKey}
                />
                {hasKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setCredential(false);
                      setApiKey("");
                    }}
                  >
                    清除
                  </button>
                )}
              </div>
              <div className="row spread key-sub-actions">
                <span className="caption row">
                  <LockKeyhole size={12} />
                  {apiKey
                    ? "保存后更新密钥"
                    : credential
                      ? "已加密保存，输入新密钥可替换"
                      : p.credential
                        ? "保存后将清除密钥"
                        : "仅保存在服务端"}
                </span>
                <button
                  type="button"
                  className="plain-btn sm-action"
                  onClick={() => setShowPool(!showPool)}
                >
                  <Layers size={13} />
                  备用密钥{backupKeys.length ? " · " + backupKeys.length : ""}
                </button>
              </div>

              {showPool && (
                <div className="key-pool-box stack">
                  <div className="caption">主密钥触发限流时，可切换到备用密钥。</div>
                  {backupKeys.map((_k, idx) => (
                    <div key={idx} className="row key-pool-row">
                      <code className="flex-one truncate">••••••••••••</code>
                      <BadgeText tone="success">备用 #{idx + 1}</BadgeText>
                      <IconButton
                        size={13}
                        icon={Trash2}
                        label="移除备用密钥"
                        onClick={() => setBackupKeys(backupKeys.filter((_, i) => i !== idx))}
                      />
                    </div>
                  ))}
                  <div className="row">
                    <input
                      className="field flex-one latin"
                      placeholder="粘贴备用 API Key，例如 sk-backup-..."
                      value={newBackupKey}
                      onChange={(e) => setNewBackupKey(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn sm"
                      disabled={!newBackupKey.trim()}
                      onClick={() => {
                        setBackupKeys([...backupKeys, newBackupKey.trim()]);
                        setNewBackupKey("");
                      }}
                    >
                      <Plus size={13} />
                      添加
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="provider-buttons row">
            <button
              type="button"
              className="plain-btn"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              <SlidersHorizontal size={14} />
              高级设置
              <ChevronDown size={13} />
            </button>
            {dirty && (
              <>
                <button type="button" className="plain-btn" onClick={resetForm}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={!valid || testing}
                  onClick={save}
                >
                  保存配置
                </button>
              </>
            )}
          </div>

          {more && (
            <div className="channel-advanced-grid stack">
              {protocol === "openai" && (
                <div className="provider-pair">
                  <div>
                    <h3>思考参数</h3>
                    <p>
                      {parameter === "auto"
                        ? "按服务地址和模型识别，不确定时沿用上游设置。"
                        : parameter === "omit"
                          ? "所有请求都沿用上游设置。"
                          : "仅用于标记了推理能力的模型，自动思考时省略此参数。"}
                    </p>
                  </div>
                  <Picker
                    label="思考参数"
                    value={parameter}
                    onChange={setParameter}
                    items={[
                      ["auto", "自动识别"],
                      ["reasoning_effort", "reasoning_effort"],
                      ["enable_thinking", "enable_thinking"],
                      ["thinking", "thinking.type"],
                      ["omit", "不传思考参数"],
                    ]}
                  />
                </div>
              )}
              <div className="provider-pair">
                <div>
                  <h3>图片生成地址</h3>
                  <p>仅当绘图接口与默认路径不同时填写完整地址。</p>
                </div>
                <input
                  aria-label="图片生成地址"
                  value={imageEndpoint}
                  className="field latin"
                  placeholder="使用默认绘图接口"
                  spellCheck={false}
                  onChange={(e) => setImageEndpoint(e.target.value)}
                />
              </div>
              <div className="provider-pair">
                <div>
                  <h3>渠道标签</h3>
                  <p>用于分组和筛选上游渠道</p>
                </div>
                <div className="row protocol-options">
                  <Picker
                    label="渠道分组"
                    items={channelTags.map((t) => [t, t])}
                    value={channelTag}
                    onChange={setChannelTag}
                  />
                </div>
              </div>

              <div className="provider-pair">
                <div>
                  <h3>路由优先级与权重</h3>
                  <p>
                    同厂商、同名称的模型优先使用高优先级渠道。同级按相对权重分配，输出开始后不再切换。
                  </p>
                </div>
                <div className="stack" style={{ gap: 10 }}>
                  <div className="row spread">
                    <span className="caption">优先级（1-10，越高越先命中）</span>
                    <Slider
                      label="渠道优先级"
                      min={1}
                      max={10}
                      value={priority}
                      change={setPriority}
                    />
                  </div>
                  <div className="row spread">
                    <span className="caption">负载均衡权重</span>
                    <Slider
                      label="负载权重"
                      min={10}
                      max={100}
                      step={10}
                      value={weight}
                      change={setWeight}
                    />
                  </div>
                </div>
              </div>

              <div className="provider-pair">
                <div>
                  <h3>请求策略与限流</h3>
                  <p>超时时长、失败重试次数与每分钟请求上限 (RPM)</p>
                </div>
                <div className="row protocol-options">
                  <Picker
                    label="超时时长"
                    items={["30", "60", "120", "300"].map((v) => [v, v + " 秒"])}
                    value={timeout}
                    onChange={changeTimeout}
                  />
                  <Picker
                    label="重试次数"
                    items={["0", "1", "2", "3"].map((v) => [
                      v,
                      v === "0" ? "不重试" : "重试 " + v + " 次",
                    ])}
                    value={retries}
                    onChange={changeRetries}
                  />
                  <Picker
                    label="速率上限"
                    items={[
                      ["0", "不限 RPM"],
                      ["60", "60 RPM"],
                      ["120", "120 RPM"],
                      ["300", "300 RPM"],
                      ["1000", "1000 RPM"],
                    ]}
                    value={rpmLimit}
                    onChange={setRpmLimit}
                  />
                </div>
              </div>

              <div className="provider-pair">
                <div>
                  <h3>自定义请求头</h3>
                  <p>例如 OpenAI-Organization、HTTP-Referer、X-Title</p>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  {customHeaders.map((h, i) => (
                    <div key={i} className="row header-kv-row">
                      <input
                        className="field latin"
                        placeholder="Header 名称"
                        value={h.key}
                        onChange={(e) =>
                          setCustomHeaders(
                            customHeaders.map((item, idx) =>
                              idx === i ? { ...item, key: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <input
                        className="field latin flex-one"
                        placeholder="Header 值"
                        value={h.value}
                        onChange={(e) =>
                          setCustomHeaders(
                            customHeaders.map((item, idx) =>
                              idx === i ? { ...item, value: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <IconButton
                        size={14}
                        icon={Trash2}
                        label="移除请求头"
                        onClick={() =>
                          setCustomHeaders(customHeaders.filter((_, idx) => idx !== i))
                        }
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn sm"
                    style={{ alignSelf: "flex-start" }}
                    onClick={() => setCustomHeaders([...customHeaders, { key: "", value: "" }])}
                  >
                    <Plus size={13} />
                    添加请求头
                  </button>
                </div>
              </div>

              <div className="provider-pair">
                <div>
                  <h3>渠道备注</h3>
                  <p>仅管理员可见，记录账号归属与维护说明</p>
                </div>
                <input
                  className="field"
                  placeholder="记录适用场景和维护说明"
                  value={note}
                  maxLength={120}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

const features = [
  ["视觉", Eye, "支持图像理解"],
  ["工具", Wrench, "支持工具调用"],
  ["推理", Atom, "支持深度思考"],
] as const;

export function ModelFeatures({ items, context }: { items: string[]; context: number }) {
  return (
    <div className="model-functions row">
      <span className="latin">{items.includes("绘图") ? "绘图" : context + "K"}</span>
      {features.map(([id, Icon, label]) =>
        items.includes(id) ? (
          <Hint label={label} key={id}>
            <span aria-label={label} className={"feat-" + id}>
              <Icon size={14} />
            </span>
          </Hint>
        ) : null,
      )}
    </div>
  );
}

function HostedModels({ provider: p }: { provider: Provider }) {
  const [filter, change] = useState("全部");
  const [query, search] = useState("");
  const [editing, setEditing] = useState<HostedModel | "new" | null>(null);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const enabled = p.models.filter((m) => m.published);
  const filtered = p.models.filter(
    (m) =>
      matchesModel(m, query) &&
      (filter === "全部" || (filter === "已发布" ? m.published : !m.published)),
  );

  async function batchPublish(show: boolean) {
    if (!p.enabled && show) {
      toast.error("请先启用渠道后再批量发布模型");
      return;
    }
    if (
      await updateProvider(
        { ...p, models: p.models.map((m) => ({ ...m, published: show })) },
        show ? "批量发布模型" : "批量下架模型",
        p.models.length + " 个模型",
      )
    ) {
      toast.success(show ? "已发布当前渠道全部模型" : "已下架当前渠道全部模型");
    }
  }

  return (
    <section className="hosted-models">
      <div className="channel-section-head row hosted-head">
        <span className="channel-symbol models">
          <Boxes size={16} />
        </span>
        <h2>模型列表</h2>
        <span className="caption">
          已发布 {enabled.length} / {p.models.length}
        </span>
        <div className="row hosted-toolbar-actions">
          <FilterInput label="搜索模型" value={query} change={search} />
          <button type="button" className="btn sm" onClick={() => setDiscoverOpen(true)}>
            <Download size={14} />
            拉取模型
          </button>
          <button type="button" className="btn sm" onClick={() => setBulkOpen(true)}>
            <Layers size={14} />
            批量导入
          </button>
          <IconButton label="添加模型" icon={Plus} size={18} onClick={() => setEditing("new")} />
        </div>
      </div>

      {!p.enabled && (
        <div className="row hosted-notice">
          <Unplug size={14} />
          启用当前渠道后，即可将所选可用模型发布至用户工作台。
        </div>
      )}

      <div className="row spread hosted-tabs-bar">
        <TextTabs
          label="模型状态"
          value={filter}
          onChange={change}
          options={[
            ["全部", "全部", p.models.length],
            ["已发布", "已发布", enabled.length],
            ["未发布", "未发布", p.models.length - enabled.length],
          ]}
        />
        {p.models.length > 0 && (
          <div className="row hosted-batch-actions">
            <button
              type="button"
              className="plain-btn sm-action"
              disabled={!p.enabled}
              onClick={() => batchPublish(true)}
            >
              全部发布
            </button>
            <button
              type="button"
              className="plain-btn sm-action"
              onClick={() => batchPublish(false)}
            >
              全部下架
            </button>
          </div>
        )}
      </div>

      {filtered.map((m) => {
        return (
          <div className="hosted-model row" key={m.id}>
            <ProviderMark logo={m.logo} color={m.color} size={24} />
            <div className="flex-one">
              <div className="row">
                <b className="truncate latin">{m.name}</b>
                {m.published && p.enabled && <Check size={13} className="published-check" />}
                {m.tags?.map((tag) => (
                  <BadgeText key={tag} tone={tag === "推荐" ? "orange" : "blue"}>
                    {tag}
                  </BadgeText>
                ))}
              </div>
              <div className="row model-sub-meta">
                <button
                  className="model-id row"
                  aria-label={"复制 " + m.remoteId}
                  onClick={() => copy(m.remoteId)}
                >
                  <span className="truncate">{m.remoteId}</span>
                  <Copy size={12} />
                </button>
                <CheckSummary id={m.id} />
              </div>
            </div>
            <ModelFeatures items={m.features} context={m.context} />
            <ModelCheckMenu providerId={p.id} model={m} />
            <IconButton
              label={"编辑 " + m.name}
              icon={PenLine}
              size={15}
              onClick={() => setEditing(m)}
            />
            <IconButton
              label={"移除 " + m.name}
              icon={Trash2}
              size={14}
              onClick={() =>
                ui.show({
                  type: "confirm",
                  title: "移除模型「" + m.name + "」？",
                  detail: "将从 " + p.name + " 渠道中移除该模型。",
                  action: "移除模型",
                  onConfirm: () => removeModel(p, m.id),
                })
              }
            />
            <Toggle
              label={"发布 " + m.name}
              disabled={!p.enabled}
              value={m.published && p.enabled}
              onChange={(v) => publish(p, m.id, v)}
            />
          </div>
        );
      })}
      {!filtered.length && (
        <div className="empty">
          <Boxes size={24} />
          {p.models.length ? "没有符合条件的模型" : "该渠道尚未配置可用模型"}
          <div className="row">
            <button type="button" className="btn primary" onClick={() => setDiscoverOpen(true)}>
              <Download size={15} />
              一键拉取上游模型
            </button>
            <button type="button" className="btn" onClick={() => setEditing("new")}>
              <Plus size={15} />
              手动添加模型
            </button>
          </div>
        </div>
      )}
      {editing && (
        <ModelEditor
          original={editing === "new" ? undefined : editing}
          provider={p}
          close={() => {
            setEditing(null);
            if (editing === "new") {
              change("全部");
              search("");
            }
          }}
        />
      )}
      {discoverOpen && <ModelDiscoveryModal provider={p} close={() => setDiscoverOpen(false)} />}
      {bulkOpen && <BulkImportModelsModal provider={p} close={() => setBulkOpen(false)} />}
    </section>
  );
}

export default function Providers() {
  const [adding, show] = useState(() => useStudio.getState().route?.target === "new");
  const provider = useProviders(
    (s) => s.channels.find((p) => p.id === s.selectedId) ?? s.channels[0],
  );
  if (!provider)
    return (
      <div className="empty">
        <Boxes size={24} />
        <h2>接入模型服务</h2>
        <p>通过渠道模板或兼容接口添加第一个模型。</p>
        <button className="btn primary" onClick={() => show(true)}>
          <Plus size={15} />
          添加提供商
        </button>
        {adding && <NewProvider close={() => show(false)} />}
      </div>
    );
  return (
    <SplitView
      current={provider.name}
      title="切换提供商"
      list={(close) => (
        <ProviderList
          current={provider}
          close={close}
          create={() => {
            close();
            show(true);
          }}
        />
      )}
    >
      <Connection key={provider.id} provider={provider} />
      <HostedModels key={provider.id + "-models"} provider={provider} />
      {adding && <NewProvider close={() => show(false)} />}
    </SplitView>
  );
}
