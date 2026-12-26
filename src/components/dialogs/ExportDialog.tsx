import { libraryIds } from "@/stores/chat";
import { useRef, useState } from "react";
import { api, warn } from "@/lib/api";
import { flush } from "@/lib/sync";
import { SharedTurns, type PublicTurn } from "./SharedSnapshot";
import { Link2, Copy, Download, Printer } from "lucide-react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { ModalFrame, Picker, Segments, Toggle } from "@/components/ui/Controls";
import { activeReply, activeThread, useChat } from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { dateLabel, copy, download, saveText } from "@/lib/actions";
import { snapshotImage } from "@/lib/snapshotImage";
import { markdownSnapshot, snapshotItem, standalone, type ExportPrefs } from "@/lib/snapshot";
import type { Turn } from "@/lib/types";
import { photoUrl } from "@/data/research";
import "@/styles/snapshot.css";
import snapshotCss from "@/styles/snapshot.css?inline";

const formats = [
  ["html", "网页 HTML"],
  ["png", "长图 PNG"],
  ["md", "Markdown"],
  ["json", "JSON"],
  ["pdf", "打印 / PDF"],
] as const;
type Format = (typeof formats)[number][0] | "link";

function SnapshotTurn({ turn, prefs }: { turn: Turn; prefs: ExportPrefs }) {
  const item = snapshotItem(turn, prefs);
  const reply = activeReply(turn);
  const blocks = reply.blocks;
  const live = useChat(libraryIds);
  return (
    <section>
      {item.quote && <blockquote>{item.quote}</blockquote>}
      {item.question && (
        <h2>
          {item.question}
          {item.attachments.length > 0 && <small> · {item.attachments.join("、")}</small>}
        </h2>
      )}
      <div className="snap-subtitle">{item.model ?? "MarkAI"}</div>
      {item.steps?.map((s, i) => (
        <div key={i} className="snap-meta">
          {i + 1}. {s.title} · {s.detail}
        </div>
      ))}
      {item.answer.map((text, i) => {
        const block = blocks[i];
        if (block.kind === "photos")
          return (
            <div className="snap-images" key={i}>
              {block.items.map((photo) => (
                <img
                  data-offline=""
                  referrerPolicy="no-referrer"
                  src={photoUrl(photo)}
                  alt={photo.alt}
                  key={photo.url || photo.name}
                />
              ))}
            </div>
          );
        if (
          block.kind === "file" &&
          block.file.kind === "image" &&
          block.file.url &&
          live.has(block.file.id)
        )
          return (
            <img
              className="snapshot-generated"
              data-offline=""
              key={i}
              src={block.file.url}
              alt={text}
            />
          );
        if (block.kind === "file") return <p key={i}>{text}</p>;
        return (
          <Markdown key={i} remarkPlugins={[remarkGfm]} components={{ img: () => null }}>
            {text}
          </Markdown>
        );
      })}
      {item.interrupted && <small>这条回复已中断</small>}
      {item.translation && (
        <blockquote>
          <Markdown remarkPlugins={[remarkGfm]}>{item.translation}</Markdown>
        </blockquote>
      )}
      {item.sources.length > 0 && (
        <div className="snap-ref">
          {item.sources.map((s, i) => (
            <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
              {i + 1}. {s.title}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
export function ExportDialog({ share = false, turnId }: { share?: boolean; turnId?: string }) {
  const thread = useChat(activeThread);
  const liveFiles = useChat(libraryIds);
  const ids = useView((s) => s.selected),
    selecting = useView((s) => s.selectMode);
  const [format, setFormat] = useState<Format>(share ? "link" : "html");
  const [link, setLink] = useState("");
  const [lifetime, expire] = useState("7");
  const [included, include] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<ExportPrefs>({
    model: true,
    sources: true,
    steps: false,
    question: true,
    translation: true,
  });
  const ref = useRef<HTMLDivElement>(null);
  if (!thread) return null;
  const turns = thread.turns.filter((t) =>
    turnId ? t.id === turnId : !selecting || ids.includes(t.id),
  );
  const partial = !!turnId || turns.length !== thread.turns.length;
  const title = !prefs.question
    ? "MarkAI 对话"
    : (partial ? turns[0]?.prompt.slice(0, 42) : thread.title) || "MarkAI 对话";
  function filesFor(t: Turn) {
    return [
      ...(prefs.question ? t.files : []),
      ...activeReply(t).blocks.flatMap((b) => (b.kind === "file" ? [b.file] : [])),
    ].filter((f) => liveFiles.has(f.id));
  }
  const attachments = [...new Map(turns.flatMap(filesFor).map((f) => [f.id, f])).values()];
  const hasPublicFile = attachments.some((f) => included.includes(f.id));
  const published: PublicTurn[] =
    format === "link"
      ? turns.map((t) => {
          const item = snapshotItem(t, { ...prefs, steps: false });
          const files = filesFor(t)
            .filter((f) => included.includes(f.id))
            .map(({ name, id, size }) => ({ name, id, size }));
          // Only the explicitly selected file list is public. Do not duplicate output
          // filenames or image alt text in the prose of an otherwise private attachment.
          const blocks = activeReply(t).blocks;
          const text = item.answer.filter(
            (_, i) => blocks[i].kind !== "file" && blocks[i].kind !== "photos",
          );
          return {
            question: item.question || "",
            model: item.model || "",
            files,
            answer: [
              ...text,
              item.translation,
              item.sources.map((s) => "- " + s.title + " · " + s.url).join("\n"),
            ]
              .filter(Boolean)
              .join("\n\n"),
          };
        })
      : [];
  const emptyShare =
    format === "link" &&
    published.every((t) => !t.answer.trim() && !t.question.trim() && !t.files?.length);
  const id = thread.id;
  const markdown = () => markdownSnapshot(title, turns, prefs);
  const raw =
    format === "json"
      ? JSON.stringify({ title, turns: turns.map((t) => snapshotItem(t, prefs)) }, null, 2)
      : format === "md"
        ? markdown()
        : null;
  const showTranslation = turns.some((turn) => activeReply(turn).translation);
  const hasSteps = turns.some((turn) => activeReply(turn).steps.length);
  const hasSources = turns.some((turn) => activeReply(turn).sources.length);
  const shareAction = {
    link: link ? "复制链接" : "创建公开链接",
    html: "保存网页",
    md: "保存文本",
    json: "保存 JSON",
    png: "保存图片",
    pdf: "打印",
  };
  const labels = [
    ["question", "包含提问"],
    ["model", "显示模型"],
    ["sources", "保留来源"],
    ["steps", "包含工具过程"],
    ["translation", "包含译文"],
  ] as const;
  async function save() {
    if (format === "link") {
      if (link) {
        await copy(link);
        return;
      }
      setBusy(true);
      try {
        await flush("thread:" + id);
        const result = await api<{ id: string }>("shares", "POST", {
          thread: id,
          lifetime,
          data: { title, turns: published },
        });
        setLink(location.origin + "/share/" + result.id);
        toast.success("链接已创建，可在设置中撤销");
      } catch (e) {
        warn(e);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (format === "pdf") {
      window.print();
      return;
    }
    setBusy(true);
    try {
      const name = title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 80) + "." + format;
      if (raw !== null) saveText(raw, name);
      if (format === "png" && ref.current) download(await snapshotImage(ref.current), name);
      if (format === "html" && ref.current) {
        const html = await standalone(ref.current, snapshotCss);
        download(new Blob([html], { type: "text/html;charset=utf-8" }), name);
      }
      toast.success("已生成对话副本");
    } catch (error) {
      toast.error(
        error instanceof Error && error.message === "long-image"
          ? "对话太长，请减少选择的问答或选择 PDF"
          : "生成副本失败，请尝试其他格式",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalFrame
      title={share ? "分享对话" : "导出对话"}
      onClose={() => ui.show(null)}
      wide
      className="export-modal"
      autoFocus={false}
    >
      {share && (
        <div className="share-formats">
          <Segments
            label="分享方式"
            value={format}
            items={[
              ["link", "链接"],
              ["html", "网页"],
              ["png", "图片"],
              ["md", "文本"],
              ["pdf", "PDF"],
              ["json", "JSON"],
            ]}
            onChange={setFormat}
          />
        </div>
      )}
      <div className="export-main">
        <div className="snapshot-box" key={format}>
          {raw !== null ? (
            <pre className="snapshot-raw">{raw}</pre>
          ) : (
            <div className="snapshot" ref={ref}>
              <h1>{title}</h1>
              <small>
                MarkAI · {dateLabel(thread.updatedAt)} · {turns.length} 组问答
              </small>
              {format === "link" ? (
                <SharedTurns turns={published} />
              ) : (
                turns.map((turn) => <SnapshotTurn key={turn.id} turn={turn} prefs={prefs} />)
              )}
              <footer>内容由 AI 生成，请注意核实</footer>
            </div>
          )}
        </div>
        <div className="export-opts">
          <b>{share ? "只读副本" : "导出选项"}</b>
          {!share && (
            <Picker label="导出格式" value={format} items={formats} onChange={setFormat} />
          )}
          {labels
            .filter(([key]) =>
              key === "steps"
                ? hasSteps && format !== "link"
                : key === "sources"
                  ? hasSources
                  : key === "translation"
                    ? showTranslation
                    : true,
            )
            .map(([key, name]) => (
              <label key={key} className="row spread">
                {name}
                <Toggle
                  label={name}
                  value={!!prefs[key]}
                  onChange={(v) => {
                    setLink("");
                    setPrefs({ ...prefs, [key]: v });
                  }}
                />
              </label>
            ))}
          {format === "link" ? (
            <>
              <label className="row spread">
                有效期
                <Picker
                  label="链接有效期"
                  value={lifetime}
                  items={[
                    ["1", "1 天"],
                    ["7", "7 天"],
                    ["30", "30 天"],
                    ["never", "长期有效"],
                  ]}
                  onChange={(v) => {
                    expire(v);
                    setLink("");
                  }}
                />
              </label>
              {!!attachments.length && (
                <div className="share-attachments">
                  <b>允许下载的附件</b>
                  {attachments.map((file) => (
                    <label className="row" key={file.id}>
                      <input
                        type="checkbox"
                        checked={included.includes(file.id)}
                        onChange={(e) => {
                          include(
                            e.target.checked
                              ? [...included, file.id]
                              : included.filter((k) => k !== file.id),
                          );
                          setLink("");
                        }}
                      />
                      <span className="truncate">{file.name}</span>
                    </label>
                  ))}
                </div>
              )}
              {emptyShare && <p className="danger caption">请至少包含一条问答或选择一个附件</p>}
              <p className="caption">
                持有链接的人可查看预览内容{hasPublicFile ? "，并下载选中的文件" : "，无法下载附件"}
                。工具过程不会公开。
              </p>
              {link && (
                <input
                  className="field"
                  readOnly
                  aria-label="公开链接"
                  onFocus={(e) => e.target.select()}
                  value={link}
                />
              )}
            </>
          ) : (
            <p className="caption">
              {share ? "副本只保存到本地，不会创建公开链接。" : "仅导出当前版本和已生成的内容。"}
              附件只保留文件名。
            </p>
          )}
        </div>
      </div>
      <div className="modal-footer">
        <span className="caption flex-one">已选 {turns.length} 组</span>
        <button className="btn" onClick={() => copy(raw ?? ref.current?.innerText ?? markdown())}>
          <Copy />
          {format === "json" ? "复制 JSON" : format === "md" ? "复制源码" : "复制文字"}
        </button>
        <button
          className="btn primary"
          disabled={busy || !turns.length || emptyShare}
          onClick={save}
        >
          {format === "link" ? <Link2 /> : format === "pdf" ? <Printer /> : <Download />}
          {busy ? "生成中…" : share ? shareAction[format] : format === "pdf" ? "打印" : "导出"}
        </button>
      </div>
    </ModalFrame>
  );
}
