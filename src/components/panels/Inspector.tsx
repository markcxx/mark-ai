import "@/styles/panels.css";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronLeft, Maximize2, Minimize2, X } from "lucide-react";
import { useEffect, useState, lazy, Suspense } from "react";
import { useOverlay } from "@/hooks/useViewport";
import { useSettings, setPrefs } from "@/stores/settings";
import { ui, useView } from "@/stores/ui";
import { IconButton } from "@/components/ui/Controls";
import { CodeBlock } from "@/components/chat/RichText";
import { Chart } from "@/components/chat/Artifacts";
import { ResizeHandle } from "@/components/shell/ResizeHandle";
import type { Panel } from "@/lib/types";
import { Sources } from "./Sources";
import { Outline, ToolInfo } from "./References";
import { FileTabs } from "./FileTabs";
import { Documents } from "./Documents";

const VisualBlock = lazy(() => import("@/components/chat/VisualBlock"));
function Content({ panel }: { panel: Exclude<Panel, { type: "file" }> }) {
  switch (panel.type) {
    case "outline":
      return <Outline />;
    case "sources":
      return <Sources panel={panel} key={panel.replyId + (panel.focusId ?? "")} />;
    case "tool":
      return <ToolInfo panel={panel} key={panel.replyId + panel.step.title} />;
    case "chart":
      return (
        <div className="inspector-scroll chart-panel">
          <Chart panel chart={panel.chart} />
        </div>
      );
    case "visual":
      return (
        <div className="inspector-scroll visual-panel">
          <Suspense
            fallback={
              <div className="page-skeleton">
                <i />
                <i />
              </div>
            }
          >
            <VisualBlock panel language={panel.language} text={panel.text} />
          </Suspense>
        </div>
      );
    case "code":
      return (
        <div className="inspector-scroll code-panel">
          <CodeBlock compact text={panel.text} language={panel.language} />
        </div>
      );
  }
}

const titles = {
  outline: "会话详情",
  sources: "网页来源",
  tool: "工具调用详情",
  file: "文件预览",
  chart: "图表详情",
  code: "代码查看器",
  visual: "图表预览",
};
export function Inspector() {
  const panel = useView((s) => s.panel);
  const tabs = useView((s) => s.fileTabs);
  const full = useView((s) => s.fullPanel);
  const hasBack = useView((s) => s.previous.length > 0);
  const preferred = useSettings((p) => p.panelWidth);
  const sidebar = useSettings((p) => (p.collapsed ? 56 : p.sidebarWidth));
  const overlay = useOverlay();
  const [viewport, setViewport] = useState(window.innerWidth);
  useEffect(() => {
    const resize = () => setViewport(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  if (!panel) return null;
  const title = panel.type === "file" ? panel.file.name : titles[panel.type];
  const available = viewport - sidebar - 8;
  const max = Math.max(348, Math.min(1120, available - 334));
  const auto =
    panel.type === "file"
      ? Math.round(Math.min(790, available * (available < 920 ? 0.58 : 0.493)))
      : Math.min(488, Math.round(available * 0.44));
  const width = Math.min(max, Math.max(348, preferred || auto));
  const content = (
    <div className="inspector">
      {panel.type === "file" ? (
        <>
          <FileTabs active={panel.file} overlay={overlay} />
          {tabs.map((file) => (
            <Documents key={file.id} file={file} active={file.id === panel.file.id} />
          ))}
        </>
      ) : (
        <>
          <header className="inspector-header">
            {hasBack && <IconButton label="返回上一级" icon={ChevronLeft} onClick={ui.back} />}
            <h2 className="flex-one truncate">{title}</h2>
            {!overlay && (
              <IconButton
                label={full ? "恢复分栏" : "全屏查看"}
                size={16}
                icon={full ? Minimize2 : Maximize2}
                onClick={ui.expand}
              />
            )}
            <IconButton label="关闭详情" icon={X} size={18} onClick={() => ui.panel(null)} />
          </header>
          <Content panel={panel} />
        </>
      )}
    </div>
  );
  if (overlay)
    return (
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) ui.panel(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="backdrop" />
          <Dialog.Content
            className="inspector-overlay"
            onEscapeKeyDown={(event) => {
              if (document.querySelector(".pswp")) event.preventDefault();
            }}
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              // Focus the dialog itself. Focusing the first tab would open a filename
              // tooltip on top of the document controls before any user interaction.
              event.preventDefault();
              if (event.currentTarget instanceof HTMLElement)
                event.currentTarget.focus({ preventScroll: true });
            }}
          >
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            {content}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  return (
    <aside
      className={"inspector-slot" + (full ? " full" : "")}
      aria-label={title}
      style={{ width: full ? undefined : width }}
    >
      {!full && (
        <ResizeHandle
          min={348}
          max={max}
          value={width}
          label="调整预览宽度"
          reset={0}
          onChange={(panelWidth) => setPrefs({ panelWidth })}
          reverse
        />
      )}
      {content}
    </aside>
  );
}
