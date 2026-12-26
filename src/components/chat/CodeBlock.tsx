import { useEffect, useState } from "react";
import { previewHtml } from "@/lib/visualization/snippets";
import {
  PanelRightOpen,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Maximize2,
  WrapText,
} from "lucide-react";
import { IconButton } from "@/components/ui/Controls";
import { copy, saveText } from "@/lib/actions";
import { useSettings } from "@/stores/settings";
import { ui } from "@/stores/ui";
import { useMatch } from "@/hooks/useViewport";
import { resolveCodeTheme } from "@/lib/renderThemes";
import { tokenize } from "@/lib/highlight";
import type { CSSProperties } from "react";

export function useDarkTheme() {
  const system = useMatch("(prefers-color-scheme:dark)");
  const mode = useSettings((s) => s.theme);
  return mode === "system" ? system : mode === "dark";
}

export default function CodeBlock({
  text,
  language,
  compact = false,
  theme,
}: {
  text: string;
  language: string;
  compact?: boolean;
  theme?: string;
}) {
  const setting = useSettings((s) => s.codeTheme);
  const resolved = resolveCodeTheme(theme ?? setting, useDarkTheme());
  const wrapPref = useSettings((s) => s.codeWrap);
  const numbered = useSettings((s) => s.codeLines);
  const footer = useSettings((s) => s.codeCopy === "always");
  const fold = useSettings((s) => s.codeAutoFold);
  const lines = text.split("\n");
  const [collapse, setCollapse] = useState<boolean>();
  const [wrap, setWrap] = useState<boolean>();
  const wrapped = wrap ?? wrapPref;
  const collapsed = collapse ?? (fold > 0 && lines.length > fold && !compact);
  const [result, show] = useState<{
    text: string;
    language: string;
    colors: Awaited<ReturnType<typeof tokenize>>;
  }>();
  useEffect(() => {
    if (collapsed || text.length > 150000) return;
    let disposed = false;
    const timer = setTimeout(() => {
      void tokenize(text, language, resolved)
        .then((colors) => {
          if (!disposed) show({ text, language, colors });
        })
        .catch(() => {
          if (!disposed) show(undefined);
        });
    }, 35);
    return () => {
      clearTimeout(timer);
      disposed = true;
    };
  }, [text, language, resolved, collapsed]);
  const colors = result?.text === text && result.language === language ? result.colors : undefined;
  const style = {
    "--code-bg": result?.colors.bg ?? "var(--paper)",
    "--code-ink": result?.colors.fg ?? "var(--text)",
  } as CSSProperties;
  return (
    <div className="code-block" style={style} data-code-theme={resolved}>
      <div className="code-head">
        <button aria-expanded={!collapsed} className="row" onClick={() => setCollapse(!collapsed)}>
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          {language || "text"}
          <span className="caption">{lines.length} 行</span>
        </button>
        <span className="flex-one" />
        {!compact && language.toLowerCase() === "html" && (
          <IconButton
            label="预览网页"
            icon={PanelRightOpen}
            size={15}
            onClick={() => ui.panel(previewHtml(text))}
          />
        )}
        <IconButton
          icon={WrapText}
          active={wrapped}
          label="自动换行"
          size={15}
          onClick={() => setWrap(!wrapped)}
        />
        <IconButton icon={Copy} label="复制代码" size={15} onClick={() => copy(text)} />
        <IconButton
          icon={Download}
          label="下载代码"
          size={15}
          onClick={() =>
            saveText(
              text,
              "snippet." +
                (({ typescript: "ts", javascript: "js", python: "py" } as Record<string, string>)[
                  language
                ] ||
                  language.replace(/[^a-z0-9]/gi, "") ||
                  "txt"),
            )
          }
        />
        {!compact && (
          <IconButton
            icon={Maximize2}
            size={15}
            label="展开代码"
            onClick={() => ui.panel({ type: "code", text, language })}
          />
        )}
      </div>
      {!collapsed && (
        <pre className={wrapped ? "wrap" : undefined}>
          <code>
            {lines.map((line, i) => (
              <span key={i} className="syntax-row" data-number={numbered ? i + 1 : undefined}>
                {colors?.tokens[i]?.map((token, k) => (
                  <span
                    key={k}
                    style={{
                      color: token.color,
                      fontStyle:
                        token.fontStyle && token.fontStyle > 0 && token.fontStyle & 1
                          ? "italic"
                          : undefined,
                      fontWeight:
                        token.fontStyle && token.fontStyle > 0 && token.fontStyle & 2
                          ? 650
                          : undefined,
                    }}
                  >
                    {token.content}
                  </span>
                )) ?? line}
                {i < lines.length - 1 ? "\n" : ""}
              </span>
            ))}
          </code>
        </pre>
      )}
      {footer && !collapsed && (
        <button className="code-duplicate plain-btn" onClick={() => copy(text)}>
          <Copy size={14} />
          复制代码
        </button>
      )}
    </div>
  );
}
