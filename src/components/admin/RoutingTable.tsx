import { ChevronDown, PenLine, Settings } from "lucide-react";
import type { HostedModel, Provider } from "@/data/providers";
import type { Model } from "@/data/catalog";
import { ProviderMark } from "@/components/ui/Identity";
import { IconButton } from "@/components/ui/Controls";
import { EmptyRecords } from "@/components/studio/Collection";
import { CheckSummary, ModelCheckMenu } from "./ModelChecks";

type Target = { provider: Provider; model: HostedModel };
type Props = {
  rows: { model: Model; targets: Target[] }[];
  filtered: boolean;
  onEdit: (p: Provider, m: HostedModel) => void;
  onConfigure: (p: Provider) => void;
  onReset: () => void;
};

const priority = (r: Target) => r.provider.priority ?? 6;

export function RoutingTable({ rows, filtered, onEdit, onConfigure, onReset }: Props) {
  if (!rows.length)
    return (
      <EmptyRecords label="暂时没有发布到工作台的模型" clear={filtered ? onReset : undefined} />
    );
  return (
    <div className="model-routing">
      <p className="caption">用户按厂商选择模型。展开可查看首选和备用渠道，同级渠道按权重分配。</p>
      <div className="route-index">
        {rows.map(({ model, targets }) => {
          const first = targets[0];
          const equal = new Set(
            targets.filter((t) => priority(t) === priority(first)).map((t) => t.provider.id),
          ).size;
          return (
            <details key={model.id}>
              <summary>
                <ProviderMark logo={model.logo} color={model.color} size={23} />
                <span className="route-identity">
                  <b className="latin truncate">{model.name}</b>
                  <small>
                    {model.family} · {model.image ? "绘图" : model.context + "K 上下文"}
                  </small>
                </span>
                <span className="route-lead truncate">
                  {equal > 1 ? equal + " 个同级渠道" : first.provider.name}
                </span>
                <span className="route-count" data-pooled={targets.length > 1}>
                  {targets.length} 条线路
                </span>
                <ChevronDown size={15} />
              </summary>
              <div className="route-targets">
                {targets.map(({ provider: p, model: m }, i) => {
                  const main = priority(targets[i]) === priority(first);
                  return (
                    <div key={m.id} className="route-target">
                      <span className="route-tier" data-main={main}>
                        {main ? "首选" : "备用"}
                      </span>
                      <button className="route-identity" onClick={() => onConfigure(p)}>
                        <b className="truncate">{p.name}</b>
                        <small className="truncate">{m.remoteId}</small>
                      </button>
                      <div className="route-status">
                        <small>
                          优先级 {p.priority ?? 6} · 权重 {p.weight ?? 100}
                        </small>
                        <CheckSummary id={m.id} />
                      </div>
                      <div className="row route-actions">
                        <ModelCheckMenu providerId={p.id} model={m} />
                        <IconButton
                          size={15}
                          icon={PenLine}
                          label={"编辑 " + p.name + " 的 " + m.name}
                          onClick={() => onEdit(p, m)}
                        />
                        <IconButton
                          size={15}
                          icon={Settings}
                          label={"配置 " + p.name}
                          onClick={() => onConfigure(p)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
