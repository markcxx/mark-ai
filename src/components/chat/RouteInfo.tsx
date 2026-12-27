import { ChevronDown, Globe } from "lucide-react";
import { Popover } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { getModel } from "@/data/catalog";
import type { Reply } from "@/lib/types";
import type { Task } from "../../../shared/intent";

const labels: Record<Task, string> = {
  simple: "日常问答与简短处理",
  general: "写作与综合整理",
  code: "编程与调试",
  deep: "复杂分析与推理",
  follow: "接续上文",
};

export function RouteInfo({ reply }: { reply: Reply }) {
  const info = reply.routing;
  if (!info || (!reply.autoModel && info.source === "fixed")) return null;
  const online = reply.skills?.includes("web");
  const search = !online
    ? "已关闭"
    : info.web === "off"
      ? "本轮无需检索"
      : info.web === "before"
        ? "回答前检索"
        : info.source === "intent"
          ? "需要外部资料"
          : "由回答模型判断";
  return (
    <Popover
      className="routing-info"
      hint="查看本轮判断"
      trigger={
        <button className="row routing-trigger" aria-label="查看本轮判断">
          {!reply.autoModel && <Globe size={12} />}
          {reply.autoModel ? "Auto" : "自动搜索"}
          <ChevronDown size={11} />
        </button>
      }
    >
      <div className="row spread">
        <b>
          {info.source === "intent"
            ? info.task
              ? "意图判断"
              : "联网判断"
            : info.source === "fallback"
              ? "已回退到本地规则"
              : info.auto
                ? "Auto · 站点指定"
                : "按当前设置选择"}
        </b>
        {info.source !== "fixed" && <span className="caption">{info.ms} ms</span>}
      </div>
      <dl>
        {info.auto && info.source !== "fixed" && (
          <>
            <dt>选用方式</dt>
            <dd>站点指定</dd>
          </>
        )}
        {info.task && (
          <>
            <dt>任务</dt>
            <dd>{labels[info.task]}</dd>
          </>
        )}
        <dt>回答模型</dt>
        <dd className="row">
          <ModelIcon id={reply.modelId} size={15} />
          {getModel(reply.modelId).name}
        </dd>
        <dt>联网搜索</dt>
        <dd>{search}</dd>
      </dl>
    </Popover>
  );
}
