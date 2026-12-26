import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FileWarning } from "lucide-react";
import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentProxy,
  type RenderTask,
} from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { IconButton } from "../ui/Controls";
import "@/styles/pdf.css";

GlobalWorkerOptions.workerSrc = workerUrl;

function Sheet({
  doc,
  index,
  width,
  root,
  aspect,
}: {
  doc: PDFDocumentProxy;
  index: number;
  width: number;
  root: HTMLDivElement;
  aspect: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const paper = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const [sizing, setAspect] = useState(aspect);
  const [visible, show] = useState(false);
  const [error, fail] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      root,
      rootMargin: "80% 0px",
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [root]);
  useEffect(() => {
    if (!visible || !width) return;
    const canvas = paper.current!;
    const text = words.current!;
    let task: RenderTask | undefined,
      layer: TextLayer | undefined,
      active = true;
    async function draw() {
      const page = await doc.getPage(index);
      if (!active) return;
      const scale = width / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      setAspect(viewport.width / viewport.height);
      const ratio = Math.min(
        devicePixelRatio || 1,
        2.5,
        Math.sqrt(12_000_000 / (width * viewport.height)),
      );
      canvas.width = Math.floor(width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      task = page.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      await task.promise;
      if (!active) return;
      text.style.setProperty("--total-scale-factor", String(viewport.scale * viewport.userUnit));
      layer = new TextLayer({
        viewport,
        container: text,
        textContentSource: page.streamTextContent(),
      });
      await layer.render();
    }
    fail(false);
    void draw().catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
      task?.cancel();
      layer?.cancel();
      text.replaceChildren();
      canvas.width = canvas.height = 0;
    };
  }, [visible, doc, index, width]);
  return (
    <section
      ref={ref}
      data-index={index}
      className="pdf-page"
      style={{ width, aspectRatio: String(sizing) }}
      aria-label={"第 " + index + " 页"}
    >
      <canvas ref={paper} />
      <div ref={words} className="pdf-text" />
      {error && <span className="viz-status">本页无法完整显示，请下载原文件查看。</span>}
    </section>
  );
}

export default function Pdf({ url, zoom }: { url: string; zoom: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0);
  const [document, load] = useState<{ doc: PDFDocumentProxy; aspect: number }>();
  const [error, fail] = useState("");
  const [page, select] = useState(1);
  const [target, edit] = useState<string>();
  const count = document?.doc.numPages ?? 0;
  useEffect(() => {
    const root = box.current!;
    const ro = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width) resize(Math.floor(contentRect.width));
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    let active = true;
    const task = getDocument({
      url,
      cMapUrl: "/api/pdf-assets/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/api/pdf-assets/standard_fonts/",
      wasmUrl: "/api/pdf-assets/wasm/",
      maxImageSize: 32_000_000,
    });
    task.onPassword = () => {
      if (active) fail("文件已加密，请下载后输入密码打开。");
    };
    void task.promise
      .then(async (doc) => {
        const page = await doc.getPage(1);
        const viewport = page.getViewport({ scale: 1 });
        if (active) load({ doc, aspect: viewport.width / viewport.height });
      })
      .catch(() => {
        if (active) fail("无法预览此 PDF，请下载后检查文件是否完整。");
      });
    return () => {
      active = false;
      void task.destroy();
    };
  }, [url]);
  useEffect(() => {
    const root = box.current!;
    if (!count || !width) return;
    const candidates = new Map<Element, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) candidates.set(entry.target, entry.intersectionRatio);
          else candidates.delete(entry.target);
        }
        const best = [...candidates].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (best) select(Number(best.getAttribute("data-index")));
      },
      { root, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );
    root.querySelectorAll(".pdf-page").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [count, width]);
  function jump(n: number) {
    if (!Number.isInteger(n) || !n) return;
    const index = Math.max(1, Math.min(count, n));
    const root = box.current!;
    const el = root.querySelector<HTMLElement>('[data-index="' + index + '"]');
    if (el) root.scrollTo({ top: el.offsetTop - 12 });
  }
  return (
    <div className="pdf-wrapper">
      <div className="pdf-scroll" ref={box} tabIndex={0} aria-label="PDF 阅读区">
        {error ? (
          <div className="empty">
            <FileWarning size={22} />
            <p>{error}</p>
          </div>
        ) : document && width && box.current ? (
          <div
            className="pdf-sheets"
            style={{ width: Math.round((Math.min(width, 1100) * zoom) / 100) }}
          >
            {Array.from({ length: count }, (_, i) => (
              <Sheet
                doc={document.doc}
                aspect={document.aspect}
                key={i}
                root={box.current!}
                index={i + 1}
                width={Math.round((Math.min(width, 1100) * zoom) / 100)}
              />
            ))}
          </div>
        ) : (
          <div className="office-loading" role="status" aria-label="正在打开 PDF">
            <i />
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
      {count > 0 && (
        <div className="pdf-navigation row">
          <IconButton
            icon={ChevronUp}
            size={15}
            label="上一页"
            disabled={page <= 1}
            onClick={() => jump(page - 1)}
          />
          <input
            aria-label="跳转页码"
            inputMode="numeric"
            value={target ?? String(page)}
            onFocus={(e) => e.target.select()}
            onChange={(e) => edit(e.target.value.replace(/\D/g, "").slice(0, 6))}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
            onBlur={() => {
              if (target) jump(Number(target));
              edit(undefined);
            }}
          />
          <span>/ {count}</span>
          <IconButton
            icon={ChevronDown}
            size={15}
            label="下一页"
            disabled={page >= count}
            onClick={() => jump(page + 1)}
          />
        </div>
      )}
    </div>
  );
}
