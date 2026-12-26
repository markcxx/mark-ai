import { externalCitations } from "./answerText";
import { getModel } from "@/data/catalog";
import { activeReply } from "@/stores/chat";
import { visibleSteps } from "./progress";
import type { Turn, Block, Reply } from "./types";

export interface ExportPrefs {
  sources: boolean;
  steps: boolean;
  model: boolean;
  question?: boolean;
  translation?: boolean;
}

function blockText(block: Block) {
  switch (block.kind) {
    case "markdown":
      return block.text;
    case "photos":
      return block.items.map((p) => "[" + p.alt + "]").join(" ");
    case "file":
      return "文件 · " + block.file.name;
    case "chart":
      return [
        "**" + block.chart.title + (block.chart.unit ? "（" + block.chart.unit + "）" : "") + "**",
        "",
        "| 类别 | " + block.chart.series.map((s) => s.name).join(" | ") + " |",
        "|---|" + block.chart.series.map(() => "---:|").join(""),
        ...block.chart.labels.map(
          (label, i) =>
            "| " + label + " | " + block.chart.series.map((s) => s.values[i]).join(" | ") + " |",
        ),
      ].join("\n");
    case "calculation":
      return block.expression + " = " + block.result;
  }
}
export function snapshotItem(turn: Turn, prefs: ExportPrefs) {
  const reply = activeReply(turn);
  const steps = visibleSteps(reply, reply.stopped);
  const sources =
    prefs.sources && steps.some((s) => s.kind === "search" || s.kind === "read")
      ? reply.sources
      : [];
  const answer = reply.blocks.map((block) => {
    const text = blockText(block);
    return externalCitations(text, sources);
  });
  return {
    question: prefs.question === false ? undefined : turn.prompt,
    attachments: prefs.question === false ? [] : turn.files.map((f) => f.name),
    quote: prefs.question === false ? undefined : turn.quotes?.map((q) => q.text).join("\n\n"),
    model: prefs.model
      ? getModel(reply.modelId).name + (reply.edited ? " · 已编辑" : "")
      : undefined,
    steps: prefs.steps
      ? steps.map((step) => ({
          title: step.title,
          detail: step.detail,
          failed: step.failed ?? false,
          consent: step.consent,
        }))
      : undefined,
    answer,
    translation: prefs.translation === false ? undefined : reply.translation,
    sources: sources.map(({ title, url }) => ({ title, url })),
    interrupted: !!reply.stopped,
  };
}
export function markdownSnapshot(title: string, turns: Turn[], prefs: ExportPrefs) {
  const content = turns.map((t) => {
    const item = snapshotItem(t, prefs);
    return [
      item.question ? "## " + item.question : null,
      item.quote
        ? item.quote
            .split("\n")
            .map((t) => "> " + t)
            .join("\n")
        : null,
      item.attachments.join("、"),
      "### " + (item.model ?? "MarkAI"),
      item.steps?.map((s) => "- " + s.title + " · " + s.detail).join("\n"),
      ...item.answer,
      item.translation,
      item.interrupted ? "_这条回复已中断_" : null,
      item.sources.length
        ? "### 来源\n\n" + item.sources.map((s) => "- [" + s.title + "](" + s.url + ")").join("\n")
        : null,
    ]
      .filter(Boolean)
      .join("\n\n");
  });
  return "# " + title + "\n\n" + content.join("\n\n---\n\n");
}
export function statusFor(reply: Reply) {
  const steps = visibleSteps(reply, reply.stopped);
  return reply.stopped
    ? "已中断"
    : steps.some((s) => s.failed)
      ? "含失败步骤"
      : steps.some((s) => s.consent === "declined")
        ? steps.find((s) => s.consent === "declined")!.title
        : "已完成";
}

async function embedded(url: string) {
  const response = await fetch(url);
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/"))
    throw Error("无法读取图片");
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function standalone(page: HTMLElement, styles: string) {
  const clone = page.cloneNode(true) as HTMLElement;
  await Promise.all(
    Array.from(clone.querySelectorAll("img[data-offline]"), async (img) => {
      const url = img.getAttribute("src");
      if (
        !url ||
        !["/media/", "/api/web-image?", "/api/files/"].some((prefix) => url.startsWith(prefix))
      ) {
        img.remove();
        return;
      }
      try {
        img.setAttribute("src", await embedded(url));
      } catch {
        if (url.startsWith("/api/files/")) throw Error("图片下载失败，请稍后重试");
        img.remove();
      }
    }),
  );
  const title = clone.querySelector("h1")?.innerHTML ?? "MarkAI";
  return (
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    title +
    "</title><style>body{margin:0;background:#fff}" +
    styles +
    "</style></head><body>" +
    clone.outerHTML +
    "</body></html>"
  );
}
