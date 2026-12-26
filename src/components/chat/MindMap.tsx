import { useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus, Download } from "lucide-react";
import { Transformer } from "markmap-lib";
import { Markmap } from "markmap-view";
import DOMPurify from "dompurify";
import { IconButton } from "../ui/Controls";
import { downloadSvg } from "@/lib/visualization/svg-export";
import { useSettings } from "@/stores/settings";

function parseMap(text: string) {
  if (
    text.length > 50000 ||
    /<\/?(?:img|script|iframe|embed|object|svg)\b|!\[[^\]]*\]\s*\(/i.test(text)
  )
    throw Error("不支持嵌入资源");
  const transformer = new Transformer([]);
  transformer.md.set({ html: false, linkify: false });
  const { root } = transformer.transform(text);
  let count = 0;
  function clean(node: typeof root, depth: number) {
    if (depth > 16 || ++count > 1000) throw Error("请减少节点或层级");
    node.content = DOMPurify.sanitize(node.content, {
      ALLOWED_TAGS: ["strong", "b", "em", "code", "del", "br", "i"],
      ALLOWED_ATTR: [],
    });
    delete node.payload;
    node.children.forEach((child) => clean(child, depth + 1));
  }
  clean(root, 0);
  return root;
}
export default function MindMap({ text }: { text: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const map = useRef<Markmap>(null);
  const reduced = useSettings((s) => s.reducedMotion);
  const [error, fail] = useState(false);
  useEffect(() => {
    const svg = ref.current!;
    let disposed = false;
    const observe = new ResizeObserver(() => {
      if (svg.clientWidth && map.current) void map.current.fit();
    });
    fail(false);
    async function render() {
      const tree = parseMap(text);
      const view = new Markmap(svg, {
        duration: reduced ? 0 : 180,
        fitRatio: 0.92,
        initialExpandLevel: 4,
        maxWidth: 240,
        maxInitialScale: 1.35,
        embedGlobalCSS: true,
      });
      map.current = view;
      await view.setData(tree);
      if (disposed) return;
      await view.fit();
      if (!disposed) observe.observe(svg);
    }
    void render().catch(() => {
      if (!disposed) fail(true);
    });
    return () => {
      disposed = true;
      observe.disconnect();
      map.current?.destroy();
      map.current = null;
      svg.replaceChildren();
    };
  }, [text, reduced]);
  return (
    <div className="mindmap-figure">
      <svg ref={ref} aria-label="思维导图，点击分支节点可展开和折叠" role="img" />
      {error ? (
        <div className="viz-status">无法显示脑图，请检查层级或减少节点数量。</div>
      ) : (
        <div className="viz-buttons row">
          <IconButton
            label="缩小脑图"
            icon={Minus}
            onClick={() => map.current?.rescale(0.8)}
            size={15}
          />
          <IconButton
            label="放大脑图"
            icon={Plus}
            onClick={() => map.current?.rescale(1.25)}
            size={15}
          />
          <IconButton
            label="适应画布"
            icon={Maximize}
            onClick={() => map.current?.fit()}
            size={15}
          />
          <IconButton
            label="下载脑图 SVG"
            icon={Download}
            onClick={() => ref.current && downloadSvg(ref.current, "思维导图")}
            size={15}
          />
        </div>
      )}
    </div>
  );
}
