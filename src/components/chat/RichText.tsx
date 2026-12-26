import { excerpt, readableSite } from "@/lib/sourceDetails";
import { isOpenCode } from "@/lib/fences";
import { useSettings } from "@/stores/settings";
import { useGeneration } from "@/stores/generation";
import {
  lazy,
  Suspense,
  type ComponentProps,
  createContext,
  useContext,
  isValidElement,
  useRef,
  useEffect,
  useState,
  memo,
  type ReactNode,
} from "react";
import Markdown, { type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, ExternalLink } from "lucide-react";
import { Popover, IconButton } from "@/components/ui/Controls";
import { SourceMark } from "@/components/ui/Identity";
import type { Reply, Source } from "@/lib/types";
import { copy } from "@/lib/actions";
import { ui } from "@/stores/ui";

const MathMarkdown = lazy(() => import("./MathMarkdown"));
const LazyVisual = lazy(() => import("./VisualBlock"));
const LazyCode = lazy(() => import("./CodeBlock"));

export function CodeBlock(props: ComponentProps<typeof LazyCode>) {
  return (
    <Suspense
      fallback={
        <div className="code-block">
          <pre>{props.text}</pre>
        </div>
      }
    >
      <LazyCode {...props} />
    </Suspense>
  );
}

function Citation({ source, index, replyId }: { source: Source; index: number; replyId: string }) {
  const preview = useGeneration((s) => s.sourcePreview);
  const site = useGeneration((s) => s.citations === "site");
  const [show, setShow] = useState(false);
  const timer = useRef<number>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hide = () => {
    cancel();
    timer.current = window.setTimeout(() => setShow(false), 180);
  };
  return (
    <Popover
      preserveFocus
      open={show}
      onOpenChange={setShow}
      className="citation-pop"
      side="top"
      align="center"
      trigger={
        <button
          className="citation"
          data-site={site}
          data-citation={source.id}
          aria-label={"来源 " + index + " · " + source.title}
          onPointerEnter={(e) => {
            if (e.pointerType !== "mouse") return;
            cancel();
            if (preview && matchMedia("(hover:hover)").matches)
              timer.current = window.setTimeout(() => setShow(true), 260);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && matchMedia("(hover:hover)").matches) hide();
          }}
          onClick={(e) => {
            if (!preview || matchMedia("(hover:hover)").matches) {
              e.preventDefault();
              cancel();
              setShow(false);
              ui.panel({ type: "sources", replyId, focusId: source.id });
            }
          }}
        >
          {site ? (
            <>
              <SourceMark source={source} />
              {source.site}
            </>
          ) : (
            index
          )}
        </button>
      }
    >
      <div
        onPointerEnter={cancel}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && matchMedia("(hover:hover)").matches) hide();
        }}
        className="citation-preview"
      >
        <a className="row caption" href={source.url} target="_blank" rel="noreferrer">
          <SourceMark source={source} />
          <span className="truncate">{readableSite(source)}</span>
          <ExternalLink size={12} />
        </a>
        <b>{source.title}</b>
        <p>{excerpt(source.description)}</p>
        <button
          className="link"
          onClick={() => {
            cancel();
            setShow(false);
            ui.panel({ type: "sources", replyId, focusId: source.id });
          }}
        >
          查看所有来源
        </button>
      </div>
    </Popover>
  );
}

function Table({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLTableElement>(null);
  return (
    <div className="md-table">
      <table ref={ref}>{children}</table>
      <IconButton
        icon={Copy}
        className="table-copy"
        size={14}
        label="复制表格"
        onClick={() => copy(ref.current?.innerText ?? "")}
      />
    </div>
  );
}
const StreamingSource = createContext<string | undefined>(undefined);
function Pre({ children, node }: { children?: ReactNode } & ExtraProps) {
  const source = useContext(StreamingSource);
  if (!isValidElement<{ children?: ReactNode; className?: string }>(children))
    return <pre>{children}</pre>;
  const language = children.props.className?.replace("language-", "") ?? "";
  const text = String(children.props.children ?? "").replace(/\n$/, "");
  const id = language.toLowerCase();
  const pending =
    source !== undefined &&
    isOpenCode(source, node?.position?.start.offset, node?.position?.end.offset);
  if (!pending && ["mermaid", "mindmap", "markmap", "echarts"].includes(id))
    return (
      <Suspense fallback={<pre>{text}</pre>}>
        <LazyVisual language={id} text={text} />
      </Suspense>
    );
  return <CodeBlock text={text} language={language} />;
}
export const RichText = memo(function RichText({
  text,
  reply,
  streamingSource,
  documentMode = false,
}: {
  text: string;
  reply?: Reply;
  streamingSource?: string;
  documentMode?: boolean;
}) {
  const math = useSettings((s) => s.renderMath);
  const Render = math && text.includes("$") ? MathMarkdown : Markdown;
  return (
    <div className="rich-text">
      <StreamingSource.Provider value={streamingSource}>
        <Suspense fallback={<span>{text}</span>}>
          <Render
            remarkPlugins={[remarkGfm]}
            components={{
              pre: Pre,
              ...(documentMode
                ? {
                    li: ({ children }: { children?: ReactNode }) => {
                      const match =
                        typeof children === "string" && children.match(/^(\d{2}:\d{2})\s+(.+)$/);
                      return match ? (
                        <li className="itinerary-item">
                          <time>{match[1]}</time>
                          <span>{match[2]}</span>
                        </li>
                      ) : (
                        <li>{children}</li>
                      );
                    },
                  }
                : {}),
              img: ({ alt }) => <span>{alt}</span>,
              table: ({ children }) => <Table>{children}</Table>,
              a: ({ href, children }) => {
                if (reply && href?.startsWith("#ref-")) {
                  const index = reply.sources.findIndex((s) => s.id === href.slice(5));
                  if (index >= 0)
                    return (
                      <Citation
                        replyId={reply.id}
                        source={reply.sources[index]}
                        index={index + 1}
                      />
                    );
                  return null;
                }
                return (
                  <a href={href} target="_blank" rel="noreferrer">
                    {children}
                  </a>
                );
              },
            }}
          >
            {text}
          </Render>
        </Suspense>
      </StreamingSource.Provider>
    </div>
  );
});
