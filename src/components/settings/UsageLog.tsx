import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ListFilter, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { IconButton, Picker } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { FilterInput } from "@/components/studio/SplitView";
import { Section } from "@/components/studio/Elements";
import { getModel } from "@/data/catalog";
import { download } from "@/lib/actions";
import { localDate } from "@/lib/calendar";
import { warn, type Usage } from "@/lib/api";
import { refreshUsage, useRuntime } from "@/stores/runtime";
import { useSettings } from "@/stores/settings";

const services: Record<string, string> = {
  chat: "对话",
  intent: "意图判断",
  image: "图片生成",
  translate: "翻译",
  speech: "朗读",
  title: "话题标题",
  summary: "上下文摘要",
  followups: "追问建议",
};
const pageSize = 10;
function modelName(row: Usage) {
  if (row.kind === "speech") return row.model;
  return getModel(row.model).name;
}
function displayTime(row: Usage, zone: string) {
  return localDate(row.time, zone, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
function usageKind(kind: string) {
  return services[kind] || kind;
}
async function exportRecords(rows: Usage[]) {
  const { unparse } = await import("papaparse");
  const csv = unparse(
    rows.map((r) => ({
      "时间 UTC": new Date(r.time).toISOString(),
      类型: usageKind(r.kind),
      服务与模型: r.model,
      "输入 Token": r.input || r.output ? r.input : "",
      "输出 Token": r.input || r.output ? r.output : "",
      "耗时 ms": r.duration,
    })),
    { escapeFormulae: true },
  );
  download(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }), "MarkAI-调用记录.csv");
}
export default function UsageLog() {
  const usage = useRuntime((s) => s.usage);
  const zone = useSettings((s) => s.timezone);
  const [text, search] = useState("");
  const [kind, filter] = useState("all");
  const [index, goto] = useState(0);
  const [loading, setLoading] = useState(false);
  const rows = useMemo(() => {
    const query = text.toLocaleLowerCase().trim();
    return usage.filter(
      (row) =>
        (kind === "all" || kind === row.kind) &&
        (!query ||
          [modelName(row), row.model, usageKind(row.kind)].some((v) =>
            v.toLocaleLowerCase().includes(query),
          )),
    );
  }, [usage, kind, text]);
  const count = Math.max(1, Math.ceil(rows.length / pageSize)),
    page = Math.min(count - 1, index);
  const total = rows.reduce((n, row) => n + row.input + row.output, 0);
  async function reload() {
    setLoading(true);
    try {
      await refreshUsage();
      toast.success("调用记录已更新");
    } catch (e) {
      warn(e);
    } finally {
      setLoading(false);
    }
  }
  return (
    <Section
      title="调用记录"
      icon={ListFilter}
      tone="violet"
      className="usage-log"
      aside={
        <>
          <IconButton label="刷新调用记录" icon={RefreshCw} disabled={loading} onClick={reload} />
          <button
            className="btn sm"
            disabled={!rows.length}
            onClick={() => void exportRecords(rows).catch(warn)}
          >
            <Download />
            导出 CSV
          </button>
        </>
      }
    >
      <div className="history-filters row">
        <FilterInput
          label="搜索厂商或模型"
          value={text}
          change={(v) => {
            search(v);
            goto(0);
          }}
        />
        <Picker
          label="请求类型"
          value={kind}
          items={[["all", "全部类型"], ...Object.entries(services)]}
          onChange={(v) => {
            filter(v);
            goto(0);
          }}
        />
        <span className="flex-one" />
        <span className="caption">
          共 {rows.length.toLocaleString()} 次 · {total.toLocaleString()} Tokens
        </span>
      </div>
      <div className="request-log">
        <div className="log-head">
          <span>请求时间</span>
          <span>类型</span>
          <span>模型</span>
          <span>输入</span>
          <span>输出</span>
          <span>耗时</span>
        </div>
        {rows.slice(page * pageSize, (page + 1) * pageSize).map((r, i) => {
          const measured = r.input > 0 || r.output > 0;
          return (
            <div className="log-row" key={r.time + "-" + i}>
              <time dateTime={new Date(r.time).toISOString()}>{displayTime(r, zone)}</time>
              <span className="log-type" data-kind={r.kind}>
                {usageKind(r.kind)}
              </span>
              <span className="log-model row">
                {r.kind !== "speech" && <ModelIcon id={r.model} size={17} />}
                <span className="truncate">{modelName(r)}</span>
              </span>
              <span data-label="输入">{measured ? r.input.toLocaleString() : "—"}</span>
              <span data-label="输出">{measured ? r.output.toLocaleString() : "—"}</span>
              <span>
                {r.duration < 1000 ? r.duration + " ms" : (r.duration / 1000).toFixed(1) + " s"}
              </span>
            </div>
          );
        })}
      </div>
      {!rows.length ? (
        <div className="empty">
          {usage.length ? "没有符合条件的调用" : "发送消息或使用翻译、朗读后，调用记录会出现在这里"}
        </div>
      ) : (
        <div className="row log-pager">
          <span className="caption flex-one">每次请求各记一条，未上报用量显示为「—」。</span>
          {count > 1 && (
            <>
              <IconButton
                label="上一页"
                icon={ChevronLeft}
                disabled={page === 0}
                onClick={() => goto(page - 1)}
              />
              <span className="caption">
                {page + 1} / {count}
              </span>
              <IconButton
                label="下一页"
                icon={ChevronRight}
                disabled={page === count - 1}
                onClick={() => goto(page + 1)}
              />
            </>
          )}
        </div>
      )}
    </Section>
  );
}
