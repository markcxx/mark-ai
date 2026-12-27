import { useState, useMemo } from "react";
import {
  ArrowUpRight,
  AudioLines,
  Globe,
  Languages,
  Save,
  ChartNoAxesColumn,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { api, warn, type Catalog, type Facilities } from "@/lib/api";
import { hydrateCatalog, useProviders } from "@/stores/providers";
import { openSettings } from "@/stores/studio";
import { Row } from "@/components/settings/Rows";
import { ModelChoice } from "@/components/settings/ModelChoice";
import { Picker } from "@/components/ui/Controls";
import { Section, BadgeText } from "@/components/studio/Elements";
import { getSpeechVoiceLabel, SPEECH_VOICES } from "../../../shared/speech-voices";
import "./facilities.css";

import { KeyPool, poolValues, savedPool, type PoolDraft } from "./KeyPool";

type Service = keyof NonNullable<Facilities["keyCounts"]>;

export function FacilitiesPage() {
  const { facilities, bindings } = useProviders();
  const initial = useMemo(() => ({ ...facilities, ...bindings }), [facilities, bindings]);
  return <ServiceForm key={facilities.revision} initial={initial} />;
}
function ServiceForm({ initial }: { initial: Facilities }) {
  const [form, set] = useState(initial);
  const [pools, setPools] = useState<Partial<Record<Service, PoolDraft>>>({});
  const [pending, busy] = useState(false);
  const [syncing, sync] = useState(false);
  async function refresh() {
    sync(true);
    try {
      const result = await api<{ count: number }>("admin/rankings/refresh", "POST");
      toast.success("已同步 " + result.count + " 个型号的公开评测");
    } catch (e) {
      warn(e);
    } finally {
      sync(false);
    }
  }
  const { speech } = form;
  const patch = (next: Partial<Facilities["speech"]>) =>
    set({ ...form, speech: { ...speech, ...next } });
  const compatible = speech.provider === "openai";
  const dirty = initial !== form || Object.keys(pools).length > 0;
  function pool(id: Service, label: string) {
    const existing = initial.keyCounts?.[id] ?? 0;
    const draft = pools[id] ?? savedPool(existing);
    const count = poolValues(draft).length;
    const help =
      count > 1
        ? count + " 把 · 按请求轮询"
        : count === 1
          ? "1 把 · 可添加轮询密钥"
          : existing
            ? "保存后移除全部密钥"
            : "尚未配置";
    return (
      <Row title={label} help={help}>
        <KeyPool
          label={label}
          draft={draft}
          change={(value) => setPools({ ...pools, [id]: value })}
        />
      </Row>
    );
  }
  async function save() {
    busy(true);
    try {
      const next = await api<Catalog>("admin/services", "PUT", {
        revision: initial.revision,
        title: form.title,
        router: form.router,
        autoModel: form.autoModel || undefined,
        translation: form.translation,
        speech,
        search: {},
        keyPools: Object.fromEntries(
          Object.entries(pools).map(([id, draft]) => [id, poolValues(draft)]),
        ),
      });
      hydrateCatalog(next);
      toast.success("系统服务已更新");
    } catch (e) {
      warn(e);
    } finally {
      busy(false);
    }
  }
  return (
    <form
      className="service-settings"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Section
        title="对话辅助"
        icon={Languages}
        description="Auto 使用站点指定的模型。标题与翻译支持用户单独设置。"
      >
        <Row
          title="Auto 对话模型"
          help="选择成本较低的型号。所有 Auto 对话固定使用它，开启深度思考也不会换模型。"
        >
          <ModelChoice
            label="Auto 对话模型"
            site
            value={form.autoModel || ""}
            change={(autoModel) => set({ ...form, autoModel })}
            filter={(m) => !m.image && !/auto[- ]review/i.test(m.name)}
          />
        </Row>
        <Row
          title="自动搜索判断"
          help="仅在开启自动搜索时判断是否联网。超时后使用本地规则，不影响回答模型。"
        >
          <ModelChoice
            label="联网判断模型"
            global
            value={form.router || "auto"}
            change={(router) => set({ ...form, router: router === "auto" ? "" : router })}
            filter={(m) => !m.image && !/auto[- ]review/i.test(m.name)}
            recommend={[
              { key: "auto", title: "自动 · " + (form.routerDefault || "暂无可用轻量模型") },
              { key: "off", title: "停用 · 仅用本地规则" },
            ]}
          />
        </Row>
        {(["title", "translation"] as const).map((id) => {
          const label = id === "title" ? "生成标题" : "消息翻译";
          return (
            <Row key={id} title={label}>
              <ModelChoice
                label={label}
                global
                value={form[id] || "follow"}
                change={(value) => set({ ...form, [id]: value === "follow" ? "" : value })}
                filter={(m) => !m.image}
                recommend={[{ key: "follow", title: "跟随对话模型" }]}
              />
            </Row>
          );
        })}
      </Section>
      <Section
        title="语音合成"
        icon={AudioLines}
        badge={
          <BadgeText tone={speech.configured ? "success" : "neutral"}>
            {speech.configured ? "已配置" : "未配置"}
          </BadgeText>
        }
        aside={
          <button type="button" className="plain-btn" onClick={() => openSettings("voice")}>
            朗读试听
            <ArrowUpRight size={13} />
          </button>
        }
      >
        <Row title="接口协议">
          <Picker
            label="语音协议"
            value={compatible ? "openai" : "dashscope"}
            items={[
              ["dashscope", "阿里云百炼 · Qwen TTS"],
              ["openai", "OpenAI 兼容 · Speech"],
            ]}
            onChange={(provider) =>
              patch({
                provider,
                model: provider === "openai" ? "gpt-4o-mini-tts" : "qwen3-tts-flash",
                voice: provider === "openai" ? "alloy" : "Cherry",
                endpoint:
                  provider === "openai"
                    ? "https://api.openai.com/v1/audio/speech"
                    : "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation",
              })
            }
          />
        </Row>
        <Row title="服务地址" help="填写完整的语音合成接口地址">
          <input
            className="field latin"
            type="url"
            aria-label="服务地址"
            value={speech.endpoint || ""}
            onChange={(e) => patch({ endpoint: e.target.value })}
          />
        </Row>
        {pool("speech", "语音密钥")}
        <Row title="模型 ID">
          <input
            className="field latin"
            aria-label="语音模型"
            value={speech.model}
            onChange={(e) => patch({ model: e.target.value })}
          />
        </Row>
        <Row title="默认音色" help={compatible ? undefined : getSpeechVoiceLabel(speech.voice)}>
          <input
            className="field latin"
            aria-label="默认音色"
            value={speech.voice}
            list="voices"
            onChange={(e) => patch({ voice: e.target.value })}
          />
          <datalist id="voices">
            {!compatible &&
              SPEECH_VOICES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
          </datalist>
        </Row>
        {!compatible && (
          <Row title="合成语言">
            <Picker
              label="合成语言"
              value={speech.language || "Auto"}
              onChange={(language) => patch({ language })}
              items={[
                ["Auto", "自动识别"],
                ["Chinese", "中文"],
                ["English", "英语"],
                ["Japanese", "日语"],
                ["Korean", "韩语"],
                ["French", "法语"],
                ["Spanish", "西班牙语"],
                ["German", "德语"],
              ]}
            />
          </Row>
        )}
      </Section>
      <Section
        title="联网搜索"
        icon={Globe}
        description="Tavily 用于检索网页和图片，Firecrawl 用于读取指定网页的正文。"
      >
        {pool("tavily", "Tavily")}
        {pool("firecrawl", "Firecrawl")}
      </Section>
      <Section
        title="模型评测"
        tone="violet"
        icon={ChartNoAxesColumn}
        description="按需同步 Artificial Analysis 的公开评测，更新失败时保留上一次数据。"
        aside={
          form.analysis && (
            <button
              type="button"
              className="btn sm"
              onClick={refresh}
              disabled={syncing || !!dirty || pending}
            >
              <RefreshCw size={13} />
              {syncing ? "同步中…" : "立即同步"}
            </button>
          )
        }
      >
        {pool("analysis", "Artificial Analysis")}
      </Section>
      <footer className="row">
        <span className="caption">多把密钥按请求轮询，鉴权失败或限流时自动换用下一把</span>
        <button
          className="btn"
          type="button"
          disabled={!dirty || pending}
          onClick={() => {
            set(initial);
            setPools({});
          }}
        >
          撤销更改
        </button>
        <button className="btn primary" type="submit" disabled={!dirty || pending}>
          <Save size={14} />
          {pending ? "保存中…" : "保存设置"}
        </button>
      </footer>
    </form>
  );
}
