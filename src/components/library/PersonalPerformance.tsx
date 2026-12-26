import { useMemo, useState } from "react";
import { getModel } from "@/data/catalog";
import { ModelIcon } from "@/components/ui/Identity";
import { Picker } from "@/components/ui/Controls";
import { useChat, setOptions } from "@/stores/chat";
import { useAvailableModels } from "@/stores/providers";
import { ui } from "@/stores/ui";
import { requireAccount, useRuntime } from "@/stores/runtime";
import type { Thread } from "@/lib/types";

const metrics = { count: "回复次数", latency: "首字响应", speed: "平均输出速度" };
type Metric = keyof typeof metrics;
function samples(threads: Thread[]) {
  const seen = new Set<string>();
  const rows = new Map<
    string,
    { id: string; count: number; response: number[]; output: number; seconds: number }
  >();
  for (const thread of threads) {
    for (const turn of thread.turns) {
      for (const r of turn.replies) {
        if (r.stopped || r.pending || r.edited || r.error || seen.has(r.id)) continue;
        seen.add(r.id);
        const row = rows.get(r.modelId) ?? {
          id: r.modelId,
          count: 0,
          response: [] as number[],
          output: 0,
          seconds: 0,
        };
        row.count++;
        if (r.firstTokenMs != null) row.response.push(r.firstTokenMs);
        if (r.usage?.output && r.duration > 0) {
          row.output += r.usage.output;
          row.seconds += r.duration;
        }
        rows.set(r.modelId, row);
      }
    }
  }
  return [...rows.values()].map(({ id, count, response, output, seconds }) => ({
    id,
    count,
    latency: response.length
      ? response.reduce((sum, n) => sum + n, 0) / response.length
      : undefined,
    speed: seconds ? output / seconds : undefined,
  }));
}
export function PersonalPerformance() {
  const [metric, choose] = useState<Metric>("count");
  const threads = useChat((s) => s.threads);
  const rows = useMemo(() => samples(threads), [threads]);
  const models = useAvailableModels();
  const actor = useRuntime((s) => s.actor);
  const selected = rows
    .flatMap((r) => (r[metric] != null ? [{ id: r.id, value: r[metric], count: r.count }] : []))
    .sort((a, b) => (metric === "latency" ? a.value - b.value : b.value - a.value));
  const best = Math.max(1, ...selected.map((r) => r.value));
  const unit = metric === "latency" ? "ms" : metric === "speed" ? "Tokens/s" : "次";
  return (
    <>
      <div className="rank-options row spread">
        <Picker
          label="实测指标"
          value={metric}
          items={Object.entries(metrics) as [Metric, string][]}
          onChange={choose}
        />
        <span className="caption">来自当前账号的有效对话 · {selected.length} 个模型</span>
      </div>
      <p className="caption rank-note">
        统计未删除对话中完整生成的各版回复。首字响应用平均等待时间，输出速度按报告的输出 Token
        数除以对应总耗时计算，包含思考和工具用时。
      </p>
      {!selected.length && (
        <div className="empty">
          {!actor ? "登录后可以查看个人实测" : "该指标还没有样本。"}
          <button
            className="btn"
            onClick={() => {
              if (requireAccount()) ui.navigate("chats");
            }}
          >
            {actor ? "返回对话" : "登录"}
          </button>
        </div>
      )}
      {selected.map(({ id, value, count }, i) => {
        const m = getModel(id);
        return (
          <div className="personal-measure row" key={id}>
            <span className="caption">{i + 1}</span>
            <ModelIcon id={id} size={20} />
            <div className="flex-one">
              <strong className="truncate">{m.name}</strong>
              <div className="truncate caption">
                {m.family || id} · {count} 次回复
              </div>
              <i style={{ width: (100 * value) / best + "%" }} />
            </div>
            <span className="latin">
              {Number(value.toFixed(1)).toLocaleString()} <small>{unit}</small>
            </span>
            <button
              className="btn sm"
              disabled={!models.some((m) => m.id === id)}
              onClick={() => {
                setOptions({ modelId: id });
                ui.navigate("chats");
                ui.focus();
              }}
            >
              使用
            </button>
          </div>
        );
      })}
    </>
  );
}
