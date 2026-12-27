import { useAssistants } from "@/stores/assistants";
import { Fragment, useState } from "react";
import {
  BookOpenText,
  Atom,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleMinus,
  Clock3,
  Globe,
  Images,
  LoaderCircle,
  Pause,
  ShieldQuestion,
} from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import clsx from "clsx";
import { getTool } from "@/data/catalog";
import type { Progress, Reply, Step } from "@/lib/types";
import { ui } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { SourceStack } from "@/components/ui/Identity";
import { thoughtParts, visibleSteps } from "@/lib/progress";

export function stepIcon(kind: Step["kind"]) {
  switch (kind) {
    case "search":
      return Globe;
    case "read":
      return BookOpenText;
    case "photos":
      return Images;
    default:
      return getTool(kind).icon;
  }
}

function ThoughtRow({ text, index, live }: { text: string; index: number; live: boolean }) {
  const [open, toggle] = useState(true);
  return (
    <div className="trace-thought">
      <button className="row" aria-expanded={open} onClick={() => toggle(!open)}>
        <Atom size={15} className="trace-atom" />
        <span className={live ? "shimmer" : undefined}>
          {live ? "正在思考" : index === 0 ? "思考" : "继续思考"}
        </span>
        <ChevronDown size={13} className="disclose" />
      </button>
      {open && <div className="thought-text">{text}</div>}
    </div>
  );
}

function TraceRow({
  step,
  reply,
  active = false,
  paused = false,
}: {
  step: Step;
  reply: Reply;
  active?: boolean;
  paused?: boolean;
}) {
  const showDuration = useSettings((s) => s.showToolDuration);
  const debug = useSettings((s) => s.toolDebug);
  const declined = step.consent === "declined";
  const Icon = active
    ? paused
      ? Pause
      : LoaderCircle
    : step.failed
      ? CircleAlert
      : declined
        ? CircleMinus
        : stepIcon(step.kind);
  const sources = step.sourceIds && reply.sources.filter((s) => step.sourceIds?.includes(s.id));
  const liveSearch = active && step.kind === "search";
  const runningDetail =
    step.kind === "search" ? step.detail : step.kind === "read" ? "正在逐条核对网页内容" : null;
  return (
    <button
      className={clsx("trace-step", !active && step.failed && "failed", declined && "declined")}
      disabled={active && !liveSearch}
      onClick={() =>
        ui.panel(
          liveSearch
            ? { type: "sources", replyId: reply.id }
            : { type: "tool", step, replyId: reply.id },
        )
      }
    >
      <span className="step-glyph">
        <Icon size={15} className={active && !paused ? "spin" : undefined} />
      </span>
      <span className="flex-one">
        <span className={clsx("step-title", active && !paused && "shimmer")}>
          {active ? (paused ? "已暂停" : step.running) : step.title}
        </span>
        {debug && (
          <code className="step-detail truncate">
            {JSON.stringify({
              tool: step.kind,
              sources: step.sourceIds,
              approval: step.consent,
              time: step.duration,
            })}
          </code>
        )}
        {(!active || runningDetail) && (
          <span className="step-detail truncate">{active ? runningDetail : step.detail}</span>
        )}
      </span>
      {liveSearch && <ChevronRight size={13} />}
      {!active && (
        <>
          {step.kind === "read" && sources && <SourceStack sources={sources} />}
          {showDuration && !declined && <small>{step.duration}s</small>}
          <ChevronRight size={13} />
        </>
      )}
    </button>
  );
}
function stepSummary(steps: Step[], searched: boolean) {
  const denied = steps.find((s) => s.consent === "declined"),
    failure = steps.find((s) => s.failed);
  if (denied) return denied.title;
  if (failure) return [failure.title, failure.error].filter(Boolean).join(" · ");
  if (searched) return "已搜索网页";
  if (!steps.length) return "已思考";
  if (steps.length === 1) return steps[0].title;

  if (steps.some((s) => s.kind === "chart")) return "已分析数据";
  return "已执行 " + steps.length + " 个步骤";
}

export function Trace({
  reply,
  progress,
  playing,
}: {
  reply: Reply;
  progress?: Progress;
  playing: boolean;
}) {
  const [override, setOverride] = useState<boolean | null>(null);
  const reduced = useSettings((p) => p.reducedMotion);
  const status = useAssistants((s) => s.items.find((a) => a.id === reply.assistant)?.status);
  const steps = visibleSteps(reply, progress);
  const active = progress?.stage === "tools" ? reply.steps[progress.doneSteps] : undefined;
  const thinking = progress?.stage === "thinking";
  const waiting = progress?.stage === "approval";
  const running = playing && (!!active || thinking);
  const trace = useSettings((s) => s.trace);
  const showDuration = useSettings((s) => s.showToolDuration);
  const display = useSettings((s) => s.thinkingDisplay);
  const thoughts = thoughtParts(reply);
  const byStep = new Map(thoughts.map((part) => [part.afterStep, part]));
  const showThinking =
    !!thoughts.length &&
    (display === "always" ||
      (display === "expand" && thinking && playing) ||
      (display === "collapse" && playing));
  const opened =
    override ??
    (showThinking || (!!reply.steps.length && (trace === "open" || (trace === "auto" && running))));
  const failure = steps.find((s) => s.failed);
  const declined = steps.find((s) => s.consent === "declined");
  const searched =
    steps.some((s) => s.kind === "search" || s.kind === "read") && reply.sources.length > 0;
  const paused = !!progress && !playing;
  if (!reply.steps.length && !thoughts.length) return null;
  const ready = steps[0] ?? active;
  const Icon = paused
    ? Pause
    : waiting
      ? ShieldQuestion
      : thinking
        ? Atom
        : running
          ? LoaderCircle
          : failure
            ? CircleAlert
            : declined
              ? CircleMinus
              : searched
                ? Globe
                : ready
                  ? stepIcon(ready.kind)
                  : Atom;
  const title = paused
    ? "执行已暂停"
    : waiting
      ? "等待你确认"
      : thinking
        ? "正在思考"
        : active
          ? status || (opened ? "正在调用工具" : active.running)
          : stepSummary(steps, searched);
  const complete = !progress && !failure && !declined;
  return (
    <div className="trace">
      <div className="trace-head">
        <button
          className={clsx("trace-toggle", failure && "danger")}
          aria-expanded={opened}
          onClick={() => setOverride(!opened)}
        >
          <Icon
            size={15}
            className={
              Icon === Atom
                ? "trace-atom"
                : running
                  ? "spin"
                  : Icon === Globe
                    ? "trace-globe"
                    : undefined
            }
          />
          <span className={running ? "shimmer" : undefined}>{title}</span>
          {running && active && (
            <span className="trace-time">
              {steps.length + 1} / {reply.steps.length}
            </span>
          )}
          {complete && showDuration && <span className="trace-time">{reply.duration}s</span>}
          <ChevronDown size={13} className="disclose" />
        </button>
        {searched && (
          <button
            className="trace-sources"
            onClick={() => ui.panel({ type: "sources", replyId: reply.id })}
          >
            <SourceStack sources={reply.sources} />
            {reply.sources.length} 个来源
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {opened && (
          <m.div
            className="trace-motion"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: [0.2, 0.72, 0.26, 1] }}
          >
            <div className="trace-body">
              {Array.from({ length: steps.length + 1 }, (_, i) => {
                const thought = byStep.get(i);
                const step = steps[i];
                return (
                  <Fragment key={i}>
                    {thought && (
                      <ThoughtRow
                        text={thought.text}
                        index={i}
                        live={playing && thinking && i === steps.length}
                      />
                    )}
                    {step && <TraceRow step={step} reply={reply} />}
                  </Fragment>
                );
              })}
              {active && (
                <TraceRow key={steps.length} step={active} reply={reply} active paused={!playing} />
              )}
              {waiting && (
                <div className="thinking-note">
                  <ShieldQuestion size={15} />
                  {progress && reply.steps[progress.doneSteps]?.askTool
                    ? "等待确认工具权限"
                    : "等待确认技能权限"}
                </div>
              )}
              {!progress && (
                <div className="trace-total">
                  {failure ? (
                    <CircleAlert size={14} />
                  ) : declined ? (
                    <CircleMinus size={14} />
                  ) : (
                    <Check size={14} />
                  )}
                  <span>
                    {failure
                      ? "有工具未完成"
                      : declined
                        ? declined.title + "，保留其他结果"
                        : steps.length
                          ? "共 " + steps.length + " 次工具调用"
                          : "已完成整理"}
                  </span>
                  {showDuration && (
                    <>
                      <Clock3 size={12} />
                      {reply.duration} 秒
                    </>
                  )}
                </div>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
