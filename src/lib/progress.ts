import type { Reply, Progress } from "./types";
export function visibleSteps(reply: Reply, progress?: Progress) {
  return progress ? reply.steps.slice(0, progress.doneSteps) : reply.steps;
}
export function replyText(reply: Reply) {
  return reply.blocks
    .map((block) => {
      switch (block.kind) {
        case "markdown":
          return block.text;
        case "file":
          return block.file.name;
        case "calculation":
          return block.expression + " = " + block.result;
        case "chart":
          return block.chart.title;
        case "photos":
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}
// The last persisted frame may still be waiting for a tool or approval after a reload.
export function interruptedReply(r: Reply, reason?: string, duration = r.duration): Partial<Reply> {
  const steps = r.steps.map((step) => {
    if (!step.executing && step.consent !== "pending") return step;
    const pending = step.consent === "pending";
    return {
      ...step,
      executing: false,
      title: pending ? "已取消确认" : "执行已中断",
      failed: !!reason,
      consent: pending ? ("declined" as const) : step.consent,
      error: reason,
      detail: pending ? "未执行本次操作" : step.detail,
    };
  });
  return {
    pending: false,
    error: reason,
    duration,
    steps,
    stopped: { stage: "writing", doneSteps: steps.length, units: 0 },
  };
}
