import { useEffect, useState } from "react";
import { Code2, Copy, Download, Maximize2, Workflow, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { IconButton } from "@/components/ui/Controls";
import { useSettings } from "@/stores/settings";
import { copy, saveText } from "@/lib/actions";
import { diagramSvg } from "@/lib/diagram";
import CodeBlock, { useDarkTheme } from "./CodeBlock";

export default function DiagramBlock({ text, theme }: { text: string; theme?: string }) {
  const pref = useSettings((s) => s.diagramTheme);
  const id = theme ?? pref;
  const dark = useDarkTheme();
  const [source, code] = useState(false);
  const [image, render] = useState<Awaited<ReturnType<typeof diagramSvg>>>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      diagramSvg(text, id, dark)
        .then((result) => {
          if (active) {
            render(result);
            fail(false);
          }
        })
        .catch(() => {
          if (active) {
            fail(true);
            render(undefined);
          }
        });
    }, 90);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text, id, dark]);
  return (
    <div className="diagram-block">
      <div className="code-head">
        <Workflow size={15} />
        <b className="flex-one">Mermaid</b>
        {!error && (
          <IconButton
            label={source ? "显示图表" : "查看图表源码"}
            icon={source ? Workflow : Code2}
            onClick={() => code(!source)}
            size={15}
          />
        )}
        <IconButton label="复制图表源码" icon={Copy} size={15} onClick={() => copy(text)} />
        {image && (
          <>
            <IconButton
              label="下载 SVG"
              size={15}
              icon={Download}
              onClick={() => saveText(image.svg, "diagram.svg")}
            />
            <Dialog.Root>
              <Dialog.Trigger asChild>
                <IconButton label="放大查看图表" size={15} icon={Maximize2} />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="backdrop" />
                <Dialog.Content
                  className="diagram-view"
                  aria-describedby={undefined}
                  style={{ background: image.bg }}
                >
                  <Dialog.Title className="sr-only">查看图表</Dialog.Title>
                  <img src={image.src} alt="Mermaid 图表" />
                  <Dialog.Close asChild>
                    <IconButton icon={X} label="关闭图表" />
                  </Dialog.Close>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        )}
      </div>
      {error && <p className="caption">暂时无法绘图，可以检查或复制下方源码。</p>}
      {error || source ? (
        <CodeBlock text={text} language="mermaid" compact />
      ) : (
        <div className="diagram-image" style={{ background: image?.bg }}>
          {image ? (
            <img src={image.src} alt="Mermaid 图表" />
          ) : (
            <div className="caption">正在绘制图表…</div>
          )}
        </div>
      )}
    </div>
  );
}
