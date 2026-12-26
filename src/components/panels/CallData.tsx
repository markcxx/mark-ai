import { useState } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { IconButton, Segments } from "@/components/ui/Controls";
import { copy } from "@/lib/actions";
import type { Block, Source, Step } from "@/lib/types";

type CallDataProps = { step: Step; prompt: string; sources: Source[]; blocks: Block[] };

function decode(data: string) {
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
}
function payload({ step, prompt, sources, blocks }: CallDataProps) {
  if (step.input)
    return {
      input: { tool: step.kind, arguments: decode(step.input) },
      output: {
        status: step.consent === "declined" ? "declined" : step.failed ? "error" : "success",
        elapsedMs: Math.round(step.duration * 1000),
        result: step.output ? decode(step.output) : step.error || step.detail,
      },
    };
  const query =
    step.kind === "search"
      ? { query: step.detail }
      : step.kind === "read"
        ? { urls: sources.map((s) => s.url) }
        : step.kind === "calculator"
          ? { expression: step.detail.split(/ = | · /)[0] }
          : { instruction: prompt, action: step.title };
  const results = sources.length ? sources.map((s) => ({ url: s.url, title: s.title })) : undefined;
  const files = blocks.flatMap((b) => (b.kind === "file" ? [b.file.name] : []));
  const chart = blocks.find((b) => b.kind === "chart");
  return {
    input: { tool: step.kind, arguments: query },
    output: {
      status: step.consent === "declined" ? "declined" : step.failed ? "error" : "success",
      message: step.detail,
      error: step.error,
      elapsedMs: Math.round(step.duration * 1000),
      results,
      files: files.length ? files : undefined,
      chart: chart?.chart,
    },
  };
}

export function CallData(props: CallDataProps) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<"input" | "output">("input");
  const json = JSON.stringify(payload(props)[tab], null, 2);
  return (
    <div className="raw-step">
      <button
        className="row spread raw-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        调用数据
        <ChevronDown size={15} className="disclose" />
      </button>
      {expanded && (
        <div className="call-json">
          <div className="row spread">
            <Segments
              label="调用数据类型"
              items={[
                ["input", "输入"],
                ["output", "输出"],
              ]}
              value={tab}
              onChange={setTab}
            />
            <IconButton label="复制调用数据" icon={Copy} size={16} onClick={() => copy(json)} />
          </div>
          <pre>{json}</pre>
        </div>
      )}
    </div>
  );
}
