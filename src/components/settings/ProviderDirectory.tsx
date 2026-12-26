import { matchesModel } from "@/lib/model-search";
import { useRuntime } from "@/stores/runtime";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  GalleryVerticalEnd,
  Plus,
  Server,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { providerDescription } from "@/data/providers";
import type { ModelGroup as Provider } from "../../../shared/model-identity";
import { chooseProvider, chooseModel, useProviders } from "@/stores/providers";
import { goTo, openAdmin, openSettings, useStudio } from "@/stores/studio";
import { favorite, setPrefs, useSettings } from "@/stores/settings";
import { IconButton, Toggle } from "@/components/ui/Controls";
import { ProviderMark } from "@/components/ui/Identity";
import { BadgeText, Section } from "@/components/studio/Elements";
import { FilterInput, SplitView } from "@/components/studio/SplitView";
import { RecordRow } from "@/components/studio/RecordRow";
import "@/styles/provider-directory.css";

const aliases: Record<string, string> = {
  anthropic: "Claude",
  google: "Gemini",
  deepseek: "deepseek",
  qwen: "Qwen",
  moonshot: "Moonshot AI",
  doubao: "豆包",
  zhipu: "智谱 · AI",
  xai: "Grok",
};
function Company({ id }: { id: string }) {
  switch (id) {
    case "google":
      return (
        <span className="company-google" aria-label="Google">
          {"Google".split("").map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </span>
      );
    case "anthropic":
      return <span className="company-anthropic">ANTHROPIC</span>;
    case "qwen":
      return (
        <span className="row">
          <i className="company-aliyun" />
          阿里巴巴
        </span>
      );
    case "doubao":
      return (
        <span className="row">
          <ProviderMark logo="volcengine" color="#2764f4" size={20} />
          字节跳动
        </span>
      );
    case "xai":
      return (
        <span className="row">
          <ProviderMark logo="xai" size={23} />
        </span>
      );
    default:
      return null;
  }
}
function Nameplate({ provider: p }: { provider: Provider }) {
  const id = p.id;
  const special = ["google", "anthropic", "doubao", "qwen", "xai"].includes(p.id);
  return (
    <span className={"provider-wordmark row latin provider-" + id}>
      {special && <Company id={id} />}
      <span className="row">
        {id !== "xai" && <ProviderMark logo={p.logo} color={p.color} size={22} />}
        <span className="truncate">{special ? aliases[id] || p.name : p.name}</span>
      </span>
    </span>
  );
}
function Switch({ provider: p, enabled }: { provider: Provider; enabled: boolean }) {
  return (
    <Toggle
      label={"在工作台启用 " + p.name}
      value={enabled}
      onChange={(show) => {
        if (chooseProvider(p, show))
          toast.success(show ? "已将 " + p.name + " 加入模型列表" : "已从模型列表隐藏 " + p.name);
      }}
    />
  );
}
function Details({ provider: p, enabled }: { provider: Provider; enabled: boolean }) {
  const { favorites, defaultModel } = useSettings();
  const excluded = useProviders((s) => s.excluded);
  const models = p.models;
  const admin = useRuntime((s) => s.admin);
  return (
    <div className="provider-details">
      <button className="plain-btn row" onClick={() => openSettings("providers")}>
        <ArrowLeft size={15} />
        全部厂商
      </button>
      <div className="provider-detail-hero">
        <div className="row spread">
          <Nameplate provider={p} />
          <Switch provider={p} enabled={enabled} />
        </div>
        <p>{providerDescription(p)}</p>
        <div className="row provider-detail-pills">
          <BadgeText tone={enabled ? "success" : "neutral"}>
            {enabled ? "工作台已启用" : "工作台已隐藏"}
          </BadgeText>
          <BadgeText tone="blue">{p.models.length} 个模型</BadgeText>
        </div>
      </div>
      <Section
        title="可用模型"
        icon={Server}
        tone="emerald"
        aside={<BadgeText tone="blue">{models.length} 个模型</BadgeText>}
        description="选择在对话模型列表中显示的模型。已有消息会保留原来的模型信息。"
      >
        {models.map((model) => {
          const visible = enabled && !excluded.includes(model.id);
          const pin = favorites.includes(model.id);
          return (
            <RecordRow
              key={model.id}
              title={model.name}
              emblem={<ProviderMark logo={p.logo} color={p.color} size={21} />}
              description={(model.image
                ? model.features
                : [model.context + "K 上下文", ...model.features]
              ).join(" · ")}
            >
              {defaultModel === model.id ? (
                <BadgeText tone="success">
                  <Check size={12} /> 默认
                </BadgeText>
              ) : (
                visible && (
                  <button
                    className="plain-btn"
                    onClick={() => {
                      setPrefs({ defaultModel: model.id });
                      toast.success("已设为新对话的默认模型");
                    }}
                  >
                    设为默认
                  </button>
                )
              )}
              <IconButton
                icon={Star}
                label={(pin ? "取消收藏 " : "收藏 ") + model.name}
                className={pin ? "star-selected" : ""}
                aria-pressed={pin}
                size={16}
                onClick={() => favorite(model.id)}
              />
              <Toggle
                label={"显示 " + model.name}
                value={visible}
                onChange={(show) => chooseModel(p, model.id, show)}
              />
            </RecordRow>
          );
        })}
      </Section>
      {admin && (
        <button
          className="btn sm"
          onClick={() => {
            openAdmin("catalog");
          }}
        >
          在管理后台配置 <ArrowUpRight size={13} />
        </button>
      )}
    </div>
  );
}

type Group = { enabled: boolean; items: Provider[] };
function List({
  groups,
  select,
  active,
}: {
  groups: Group[];
  select: (p: Provider) => void;
  active?: string;
}) {
  const [collapsed, toggle] = useState<boolean[]>([]);
  return (
    <>
      {groups.map(({ enabled, items }) => {
        const open = !collapsed.includes(enabled);
        return (
          <section key={String(enabled)}>
            <button
              className="row split-group"
              aria-expanded={open}
              onClick={() =>
                toggle(open ? [...collapsed, enabled] : collapsed.filter((key) => key !== enabled))
              }
            >
              {enabled ? "已启用" : "未启用"}
              <ChevronDown size={11} />
            </button>
            {open &&
              items.map((p) => (
                <button
                  key={p.id}
                  className="row split-item"
                  onClick={() => select(p)}
                  aria-pressed={active === p.id}
                >
                  <span className={"provider-mini mini-" + p.logo}>
                    <ProviderMark
                      logo={p.logo === "claude" ? "anthropic" : p.logo}
                      color={p.logo === "claude" ? undefined : p.color}
                      size={16}
                    />
                  </span>
                  <span className="truncate flex-one">{p.name}</span>
                  {enabled && <i className="status-dot online" />}
                </button>
              ))}
          </section>
        );
      })}
    </>
  );
}
function Gallery({
  groups,
  select,
  capability,
  onCapability,
}: {
  groups: Group[];
  select: (p: Provider) => void;
  capability: string;
  onCapability: (v: string) => void;
}) {
  const admin = useRuntime((s) => s.admin);
  return (
    <div className="provider-gallery">
      <div className="directory-actions row">
        <select
          aria-label="按模型能力筛选"
          value={capability}
          onChange={(e) => onCapability(e.target.value)}
        >
          <option value="all">全部能力</option>
          {["视觉", "推理", "工具", "绘图"].map((k) => (
            <option value={k} key={k}>
              {k}
            </option>
          ))}
        </select>
        {admin && (
          <button className="plain-btn" onClick={() => openAdmin("providers")}>
            管理渠道
            <ArrowUpRight size={13} />
          </button>
        )}
      </div>
      {groups.map(({ enabled, items }) => (
        <section key={String(enabled)}>
          <h2 className="row">
            {enabled ? "已启用厂商" : "未启用厂商"}
            <span className="provider-count">{items.length}</span>
          </h2>
          <div className="provider-tiles">
            {items.map((p) => {
              const pModels = p.models;
              return (
                <article className="provider-tile" key={p.id}>
                  <button aria-label={"查看 " + p.name + " 的模型"} onClick={() => select(p)}>
                    <div className="row spread tile-top-meta">
                      <Nameplate provider={p} />
                    </div>
                    <span className="provider-desc">{providerDescription(p)}</span>
                  </button>
                  <div className="row spread">
                    <span className="caption tile-count">{pModels.length} 个可用模型</span>
                    <Switch provider={p} enabled={enabled} />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export function ProviderDirectory() {
  const { providers, hidden, excluded } = useProviders();
  const id = useStudio((s) => s.route?.target);
  const [query, setQuery] = useState("");
  const [capability, setCapability] = useState("all");
  const published = providers.filter((p) => p.models.length);
  const selected = published.find((p) => p.id === id);
  const isActive = (p: Provider) =>
    !hidden.includes(p.id) && p.models.some((m) => !excluded.includes(m.id));
  const list = published.filter((p) => {
    const pModels = p.models;
    if (capability !== "all" && !pModels.some((m) => m.features.includes(capability))) return false;
    return pModels.some((m) => matchesModel(m, query));
  });
  const groups = [true, false]
    .map((enabled) => ({ enabled, items: list.filter((p) => isActive(p) === enabled) }))
    .filter((g) => g.items.length);
  const select = (p: Provider) => goTo({ scope: "settings", page: "providers", target: p.id });
  const admin = useRuntime((s) => s.admin);

  return (
    <SplitView
      current={selected?.name ?? "全部厂商"}
      title="选择厂商"
      list={(close) => (
        <>
          <div className="row split-search">
            <FilterInput label="搜索厂商…" value={query} change={setQuery} />
            {admin && (
              <IconButton
                label="前往管理后台添加提供商"
                size={16}
                icon={Plus}
                onClick={() => goTo({ scope: "admin", page: "providers", target: "new" })}
              />
            )}
          </div>
          <div className="split-list">
            <button
              className="row split-item"
              aria-pressed={!selected}
              onClick={() => {
                close();
                if (selected) openSettings("providers");
                else setQuery("");
              }}
            >
              <GalleryVerticalEnd size={15} />
              全部
            </button>
            <List
              groups={groups}
              select={(p) => {
                select(p);
                close();
              }}
              active={selected?.id}
            />
            {!groups.length && <div className="empty">未找到厂商</div>}
          </div>
        </>
      )}
    >
      {selected ? (
        <Details provider={selected} enabled={isActive(selected)} />
      ) : groups.length ? (
        <Gallery
          groups={groups}
          select={select}

          capability={capability}
          onCapability={setCapability}
        />
      ) : (
        <div className="empty">
          没有符合条件的厂商
          <button
            className="link"
            onClick={() => {
              setQuery("");
              setCapability("all");
            }}
          >
            清空筛选
          </button>
        </div>
      )}
    </SplitView>
  );
}
