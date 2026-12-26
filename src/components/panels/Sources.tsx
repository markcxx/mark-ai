import { useEffect, useRef, useState } from "react";
import { excerpt, readableSite } from "@/lib/sourceDetails";
import { ChevronDown, ChevronUp, Copy, ExternalLink, Search, X } from "lucide-react";
import { useOverlay } from "@/hooks/useViewport";
import { copy } from "@/lib/actions";
import { visibleSteps } from "@/lib/progress";
import type { Panel, Source } from "@/lib/types";
import { findReply, useChat } from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { Gallery } from "@/components/chat/Attachments";
import { IconButton, Hint } from "@/components/ui/Controls";
import { SourceMark } from "@/components/ui/Identity";

type Filter = "all" | "cited" | "images";

function Highlight({ text, query }: { text: string; query: string }) {
  const offset = text.toLowerCase().indexOf(query);
  if (!query || offset < 0) return text;
  return (
    <>
      {text.slice(0, offset)}
      <mark>{text.slice(offset, offset + query.length)}</mark>
      {text.slice(offset + query.length)}
    </>
  );
}

function SourceItem({
  source,
  index,
  focused,
  query,
  onLocate,
}: {
  source: Source;
  index: number;
  focused: boolean;
  query: string;
  onLocate?: () => void;
}) {
  const summary = useRef<HTMLParagraphElement>(null);
  const [expanded, toggle] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const element = useRef<HTMLLIElement>(null);
  const description = excerpt(source.description);
  const open = expanded || !!query;
  useEffect(() => {
    const el = summary.current;
    if (!el || open) return;
    const observer = new ResizeObserver(() => setTruncated(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, description]);
  useEffect(() => {
    if (focused) element.current?.scrollIntoView({ block: "nearest" });
  }, [focused]);
  return (
    <li className="source-item" ref={element} data-focused={focused}>
      <div className="row source-meta">
        <SourceMark source={source} />
        <span className="truncate flex-one source-domain">
          <Highlight text={readableSite(source)} query={query} />
        </span>
        {source.publishedDate && (
          <time dateTime={source.publishedDate}>{source.publishedDate}</time>
        )}
        <IconButton
          icon={Copy}
          size={14}
          label={"复制链接 " + index}
          onClick={() => copy(source.url)}
        />
        {onLocate ? (
          <Hint label={"定位正文引用 " + index}>
            <button className="source-no" aria-label={"定位正文引用 " + index} onClick={onLocate}>
              {index}
            </button>
          </Hint>
        ) : (
          <span className="source-no">{index}</span>
        )}
      </div>
      <a href={source.url} target="_blank" rel="noreferrer">
        <span>
          <Highlight text={source.title} query={query} />
        </span>
        <ExternalLink size={14} />
      </a>
      {description && (
        <p ref={summary} data-open={open}>
          <Highlight text={description} query={query} />
        </p>
      )}
      {truncated && !query && (
        <button className="source-more" aria-expanded={open} onClick={() => toggle(!open)}>
          {open ? (
            <>
              收起摘要
              <ChevronUp size={13} />
            </>
          ) : (
            <>
              展开摘要
              <ChevronDown size={13} />
            </>
          )}
        </button>
      )}
    </li>
  );
}

function LoadingSources({ stopped }: { stopped: boolean }) {
  return (
    <div className="source-pending" role="status">
      {stopped ? (
        <span className="secondary">检索已停止，可在对话里继续生成。</span>
      ) : (
        <>
          <span className="shimmer">正在检索网页…</span>
          {[0, 1, 2, 3].map((i) => (
            <div className="skeleton-result" key={i}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function Sources({ panel }: { panel: Extract<Panel, { type: "sources" }> }) {
  const reply = useChat((s) => findReply(s, panel.replyId));
  const run = useChat((s) => (s.run?.replyId === panel.replyId ? s.run : undefined));
  const overlay = useOverlay();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  if (!reply) return <div className="empty">未找到这条回复</div>;
  const progress = run ?? reply.stopped;
  const searched = visibleSteps(reply, progress).some(
    (s) => s.kind === "search" || s.kind === "read",
  );
  const blocks = reply.blocks;
  const photos = blocks.flatMap((b) => (b.kind === "photos" ? b.items : []));
  const cited = new Set(
    blocks.flatMap((b) =>
      b.kind === "markdown" ? Array.from(b.text.matchAll(/\]\(#ref-([\w-]+)\)/g), (m) => m[1]) : [],
    ),
  );
  const term = query.trim().toLowerCase();
  const results = reply.sources.filter(
    (source) =>
      (filter !== "cited" || cited.has(source.id)) &&
      (source.site + source.title + source.description + source.url).toLowerCase().includes(term),
  );
  const all: [Filter, string, number][] = [
    ["all", "全部", reply.sources.length],
    ["cited", "已引用", cited.size],
    ["images", "图片", photos.length],
  ];
  function locate(id: string) {
    if (overlay) ui.panel(null);
    else if (useView.getState().fullPanel) ui.expand();
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        '[data-reply="' + panel.replyId + '"] [data-citation="' + id + '"]',
      );
      if (!target) return;
      target.scrollIntoView({ block: "center" });
      const text = target.closest("p") ?? target;
      text.classList.remove("located-source");
      void target.offsetWidth;
      text.classList.add("located-source");
    });
  }
  if (!searched && !reply.sources.length) return <LoadingSources stopped={!!reply.stopped} />;
  return (
    <>
      <div className="sources-toolbar">
        {filter !== "images" && (
          <label className="row field">
            <Search size={15} />
            <input
              className="flex-one"
              placeholder="搜索来源"
              aria-label="搜索来源"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <IconButton label="清空来源搜索" icon={X} size={14} onClick={() => setQuery("")} />
            ) : (
              <span className="caption">{results.length} 个来源</span>
            )}
          </label>
        )}
        <div className="source-filters" aria-label="来源分类" role="group">
          {all
            .filter(([, , count]) => count)
            .map(([id, name, count]) => (
              <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
                {name}
                <span>{count}</span>
              </button>
            ))}
        </div>
      </div>
      <div className="inspector-scroll" key={filter}>
        {filter === "images" ? (
          <Gallery items={photos} />
        ) : (
          <>
            <ol className="sources">
              {results.map((s) => (
                <SourceItem
                  key={s.id}
                  source={s}
                  query={term}
                  focused={s.id === panel.focusId}
                  index={reply.sources.indexOf(s) + 1}
                  onLocate={cited.has(s.id) ? () => locate(s.id) : undefined}
                />
              ))}
            </ol>
            {!results.length && <div className="empty">没有匹配的来源</div>}
            {!!results.length && (
              <div className="sources-note">
                点击标题打开原文{cited.size ? "，点击蓝色序号回到正文" : ""}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
