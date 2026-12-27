import { useState } from "react";
import { ArrowUpRight, Filter, Globe, Plus, Search, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { parseSites } from "@/lib/sites";
import { api, warn } from "@/lib/api";
import { searchOptions } from "@/lib/requestChat";
import { setGeneration, useGeneration } from "@/stores/generation";
import { setPrefs, useSettings } from "@/stores/settings";
import { tryExample } from "@/stores/chat";
import { leaveStudio } from "@/stores/studio";
import { IconButton, Picker, Segments } from "@/components/ui/Controls";
import { BadgeText, PageActions, Section, Slider } from "@/components/studio/Elements";
import { Row, SwitchRow } from "./Rows";
import "@/styles/web-settings.css";

function SearchPreview() {
  const [query, edit] = useState(""),
    [pending, busy] = useState(false);
  const [results, set] = useState<{ title: string; url: string; content: string }[]>();
  return (
    <form
      className="live-search"
      onSubmit={async (e) => {
        e.preventDefault();
        busy(true);
        try {
          set(await api("search", "POST", { query, options: searchOptions() }));
        } catch (e) {
          warn(e);
        } finally {
          busy(false);
        }
      }}
    >
      <div className="row">
        <input
          className="field flex-one"
          placeholder="输入关键词，试用当前检索设置"
          maxLength={500}
          value={query}
          onChange={(e) => edit(e.target.value)}
        />
        <button className="btn" disabled={!query.trim() || pending}>
          <Search size={14} />
          {pending ? "检索中…" : "搜索"}
        </button>
      </div>
      {results?.map((r, i) => (
        <a href={r.url} key={i} target="_blank" rel="noreferrer">
          <b>{r.title}</b>
          <small>{new URL(r.url).hostname}</small>
          <p>{r.content}</p>
        </a>
      ))}
      {results && !results.length && <p>没有符合筛选条件的结果</p>}
    </form>
  );
}
function DomainList({
  value,
  onChange,
  ariaLabel,
  placeholder,
  duplicateMessage,
}: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
  placeholder: string;
  duplicateMessage: string;
}) {
  const [input, set] = useState("");
  const sites = parseSites(value).hosts;
  function addSites() {
    const { hosts, invalid } = parseSites(input);
    if (invalid.length || !hosts.length) {
      toast.error("请输入有效域名，例如 example.com");
      return;
    }
    const next = [...new Set([...sites, ...hosts])];
    if (next.length === sites.length) toast(duplicateMessage);
    onChange(next.join("\n"));
    set("");
  }
  return (
    <div className="site-exclusions">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          addSites();
        }}
      >
        <input
          className="field flex-one"
          aria-label={ariaLabel}
          value={input}
          onChange={(e) => set(e.target.value)}
          placeholder={placeholder}
        />
        <button className="btn" disabled={!input.trim()}>
          <Plus />
          添加
        </button>
      </form>
      {sites.length > 0 && (
        <div className="domain-tags">
          {sites.map((host) => (
            <span key={host} className="row">
              <span className="truncate">{host}</span>
              <IconButton
                icon={X}
                label={"移除 " + host}
                size={13}
                onClick={() => onChange(sites.filter((h) => h !== host).join("\n"))}
              />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function WebSettings() {
  const s = useGeneration();
  const mode = useSettings((p) => p.defaultSearchMode);
  const enabled = useSettings((p) => p.defaultSearch);
  const names = (arr: string[]) => arr.map<[string, string]>((v) => [v, v]);
  return (
    <>
      <PageActions
        badge={
          <BadgeText tone={enabled ? "success" : "neutral"}>
            {enabled ? "默认开启" : "按需开启"}
          </BadgeText>
        }
        actions={
          <button
            className="btn sm"
            onClick={() => {
              leaveStudio();
              tryExample("research");
            }}
          >
            在对话中试用 <ArrowUpRight size={14} />
          </button>
        }
      />

      <Section title="搜索偏好" icon={Globe} tone="blue">
        <SwitchRow
          title="新对话默认联网"
          help="使用 Tavily 检索，按需读取网页正文"
          value={enabled}
          change={(defaultSearch) => setPrefs({ defaultSearch })}
        />
        <Row
          title="联网模式"
          help={
            mode === "auto"
              ? "日常对话直接回答，需要外部证据时按需检索。无工具能力的模型仅在明确需要联网时预先检索。"
              : "每次发送时先检索网页或读取指定链接。"
          }
        >
          <Segments
            label="联网模式"
            items={[
              ["auto", "自动搜索"],
              ["always", "始终搜索"],
            ]}
            value={mode}
            onChange={(defaultSearchMode) => setPrefs({ defaultSearchMode })}
          />
        </Row>
        <Row title="搜索方式" help="深入检索能获取更丰富的内容，耗时也会更长">
          <Segments
            label="搜索方式"
            items={[
              ["auto", "自动"],
              ["quick", "快速"],
              ["deep", "深入"],
            ]}
            value={s.searchMethod}
            onChange={(searchMethod) => setGeneration({ searchMethod })}
          />
        </Row>
        <SwitchRow
          title="深度抓取正文"
          help="自动读取高相关度网页的完整正文，补充搜索摘要"
          value={s.autoFetchWeb}
          change={(autoFetchWeb) => setGeneration({ autoFetchWeb })}
        />
        <Row title="搜索语言" help="优先返回指定语言的网页，仍会保留其他语言的相关结果">
          <Picker
            label="搜索语言"
            items={[
              ["auto", "跟随提问"],
              ...names([
                "简体中文",
                "繁體中文",
                "English",
                "日本語",
                "한국어",
                "Français",
                "Deutsch",
                "Español",
              ]),
            ]}
            value={s.searchLocale}
            onChange={(searchLocale) => setGeneration({ searchLocale })}
          />
        </Row>
        <Row
          title="优先地区"
          help={s.searchRegion === "中国香港" ? "检索时补充「香港」关键词" : undefined}
        >
          <Picker
            label="优先地区"
            items={[
              ["auto", "不限地区"],
              ...names([
                "中国大陆",
                "中国香港",
                "中国台湾",
                "新加坡",
                "日本",
                "美国",
                "英国",
                "法国",
                "德国",
              ]),
            ]}
            value={s.searchRegion}
            onChange={(searchRegion) => setGeneration({ searchRegion })}
          />
        </Row>
        <Row title="时间范围">
          <Picker
            label="时间范围"
            items={[
              ["all", "不限时间"],
              ["1", "过去 24 小时"],
              ["7", "过去一周"],
              ["30", "过去一个月"],
              ["365", "过去一年"],
            ]}
            value={s.searchPeriod}
            onChange={(searchPeriod) => setGeneration({ searchPeriod })}
          />
        </Row>
        <Row title="最多保留来源" help="单次检索最多返回 20 条来源">
          <Slider
            label="最多保留来源"
            min={1}
            max={20}
            value={s.searchResultCount}
            change={(searchResultCount) => setGeneration({ searchResultCount })}
            unit=" 个"
          />
        </Row>
        <Row title="搜索结果缓存时长" help="相同查询在有效期内直接复用结果，加快响应速度">
          <Picker
            label="搜索结果缓存时长"
            value={s.searchCacheTtl}
            items={[
              ["0", "不缓存（每次实时）"],
              ["15", "15 分钟"],
              ["60", "1 小时"],
              ["360", "6 小时"],
            ]}
            onChange={(searchCacheTtl) => setGeneration({ searchCacheTtl })}
          />
        </Row>
      </Section>

      <Section title="结果与引用" icon={Sparkles}>
        <Row stack title="效果预览" help="点击搜索会使用已配置的联网服务，不会创建新对话。">
          <SearchPreview />
        </Row>
        <Row title="引用样式">
          <Segments
            label="引用样式"
            items={[
              ["number", "数字序号"],
              ["site", "站点名称"],
            ]}
            value={s.citations}
            onChange={(citations) => setGeneration({ citations })}
          />
        </Row>
        <SwitchRow
          title="搜索图片"
          help="有匹配的图片时，在回复中展示画廊"
          value={s.searchImages}
          change={(searchImages) => setGeneration({ searchImages })}
        />
        <SwitchRow
          title="悬停预览来源"
          help="关闭后可直接点击引用查看来源详情"
          value={s.sourcePreview}
          change={(sourcePreview) => setGeneration({ sourcePreview })}
        />
        <SwitchRow
          title="自动打开来源面板"
          help="回复完成后展开，不打断正在查看的文件"
          value={s.openSources}
          change={(openSources) => setGeneration({ openSources })}
        />
      </Section>

      <Section title="站点过滤" icon={Filter}>
        <Row stack title="优先站点" help="搜索时优先参考的权威文档或官方站点域名（白名单加权）">
          <DomainList
            value={s.preferredSites}
            onChange={(preferredSites) => setGeneration({ preferredSites })}
            ariaLabel="优先站点域名"
            placeholder="例如 developer.mozilla.org"
            duplicateMessage="这个站点已在优先列表中"
          />
        </Row>
        <Row
          stack
          title="排除站点"
          help="包含子域名。多个地址用空格或逗号隔开，修改后对下次搜索生效。"
        >
          <DomainList
            value={s.blockedSites}
            onChange={(blockedSites) => setGeneration({ blockedSites })}
            ariaLabel="站点域名"
            placeholder="example.com"
            duplicateMessage="这个站点已被排除"
          />
        </Row>
      </Section>
    </>
  );
}
