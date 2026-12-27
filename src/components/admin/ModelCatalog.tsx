import { isCompactionModel } from "../../../shared/model-identity";
import { useState } from "react";
import { ChevronDown, PenLine, Plus } from "lucide-react";
import { type HostedModel, type Provider } from "@/data/providers";
import { openAdmin, openSettings } from "@/stores/studio";
import { publish, selectProvider, useProviders } from "@/stores/providers";
import { IconButton, Menu, MenuItem, Picker, Toggle } from "@/components/ui/Controls";
import { ProviderMark } from "@/components/ui/Identity";
import { CollectionBar, EmptyRecords } from "@/components/studio/Collection";
import { BadgeText, Jump, PageActions, TextTabs } from "@/components/studio/Elements";
import { matchesModel } from "@/lib/model-search";
import { RoutingTable } from "./RoutingTable";
import { ModelEditor } from "./ProviderDialogs";
import { ModelFeatures } from "./Providers";

type EditTarget = { provider: Provider; model?: HostedModel };
const stateOf = (p: Provider, m: HostedModel) =>
  !p.enabled ? "paused" : m.published ? "live" : "draft";
export function ModelCatalog() {
  const providers = useProviders((s) => s.channels);
  const [editing, edit] = useState<EditTarget | null>(null);
  const [query, search] = useState("");
  const [source, choose] = useState("all");
  const [status, filter] = useState("workbench");
  const groups = useProviders((s) => s.providers);
  const routes = useProviders((s) => s.routes);
  const entries = new Map(
    providers.flatMap((provider) =>
      provider.models.map(
        (model) => [model.id, { provider, model, state: stateOf(provider, model) }] as const,
      ),
    ),
  );
  const publicModels = groups.flatMap((g) => g.models);
  const visible = publicModels.length;
  const published = Object.values(routes).reduce((n, ids) => n + ids.length, 0);
  const rows = [...entries.values()].filter(
    ({ provider, model }) =>
      (source === "all" || source === provider.id) &&
      (matchesModel(model, query) ||
        provider.name.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const matches = new Set(rows.map((r) => r.model.id));
  const preview = publicModels.flatMap((model) => {
    const targets = (routes[model.id] ?? []).flatMap((id) => entries.get(id) ?? []);
    if (
      !targets.some((t) => matches.has(t.model.id)) &&
      (!matchesModel(model, query) ||
        !targets.some((t) => source === "all" || t.provider.id === source))
    )
      return [];
    return targets.length ? [{ model, targets }] : [];
  });
  const count = (key: string) => rows.filter((r) => r.state === key).length;
  const list = rows.filter((r) => status === "all" || r.state === status);
  function connection(p: Provider) {
    selectProvider(p.id);
    openAdmin("providers");
  }
  return (
    <>
      <PageActions
        badge={
          <BadgeText tone="success">
            {visible} 个模型 · {published} 条已发布线路
          </BadgeText>
        }
        actions={<Jump onClick={() => openSettings("models")}>查看个人设置</Jump>}
      />
      <TextTabs
        label="模型发布状态"
        value={status}
        onChange={filter}
        options={[
          ["workbench", "工作台", preview.length],
          ["all", "渠道明细", rows.length],
          ["live", "已发布", count("live")],
          ["draft", "未发布", count("draft")],
          ["paused", "服务停用", count("paused")],
        ]}
      />
      <CollectionBar label="搜索名称、模型 ID、能力" query={query} search={search}>
        <Picker
          label="筛选提供商"
          value={source}
          items={[["all", "全部提供商"], ...providers.map((p) => [p.id, p.name] as const)]}
          onChange={choose}
        />
        <Menu
          trigger={
            <button className="btn primary">
              <Plus />
              添加模型
              <ChevronDown size={13} />
            </button>
          }
        >
          <div className="menu-label">选择提供商</div>
          {providers.map((p) => (
            <MenuItem key={p.id} onSelect={() => edit({ provider: p })}>
              <span className="row">
                <ProviderMark logo={p.logo} color={p.color} />
                <span className="truncate">{p.name}</span>
              </span>
            </MenuItem>
          ))}
        </Menu>
      </CollectionBar>
      {status === "workbench" ? (
        <RoutingTable
          rows={preview}
          filtered={!!query || source !== "all"}
          onEdit={(provider, model) => edit({ provider, model })}
          onConfigure={connection}
          onReset={() => {
            search("");
            choose("all");
          }}
        />
      ) : (
        <div className="ops-list ops-models">
          <div className="ops-columns">
            <span>模型 / ID</span>
            <span>提供商</span>
            <span>上下文与能力</span>
            <span>发布</span>
          </div>
          {list.map(({ provider: p, model: m, state }) => {
            return (
              <div className="ops-entry" key={m.id}>
                <button className="ops-name row" onClick={() => edit({ provider: p, model: m })}>
                  <ProviderMark logo={p.logo} color={p.color} size={23} />
                  <span className="flex-one">
                    <b className="truncate latin">{m.name}</b>
                    <small className="truncate">{m.remoteId}</small>
                  </span>
                </button>
                <button className="ops-source truncate" onClick={() => connection(p)}>
                  {p.name}
                </button>
                <ModelFeatures items={m.features} context={m.context} />
                <div className="ops-actions row">
                  {isCompactionModel(m) ? (
                    <small className="caption">压缩专用</small>
                  ) : state === "paused" ? (
                    <button className="link" onClick={() => connection(p)}>
                      配置
                    </button>
                  ) : (
                    <Toggle
                      value={m.published}
                      label={"发布 " + m.name}
                      onChange={(next) => publish(p, m.id, next)}
                    />
                  )}
                  <IconButton
                    label={"编辑 " + m.name}
                    icon={PenLine}
                    size={15}
                    onClick={() => edit({ provider: p, model: m })}
                  />
                </div>
              </div>
            );
          })}
          {!list.length && (
            <EmptyRecords
              label="暂无模型"
              clear={() => {
                filter("all");
                choose("all");
                search("");
              }}
            />
          )}
        </div>
      )}
      {editing && (
        <ModelEditor
          provider={editing.provider}
          original={editing.model}
          close={() => edit(null)}
        />
      )}
    </>
  );
}
