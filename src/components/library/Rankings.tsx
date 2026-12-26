import { useState, useRef } from "react";
import {
  ArrowLeft,
  Boxes,
  BrainCircuit,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Gauge,
  Info,
  LayoutDashboard,
  RefreshCw,
} from "lucide-react";
import { IconButton, Popover } from "@/components/ui/Controls";
import { MobileMenu } from "@/components/shell/Header";
import "@/styles/library.css";
import { useRemote } from "@/hooks/useRemote";
import { ui } from "@/stores/ui";
import { useRuntime } from "@/stores/runtime";
import { openAdmin } from "@/stores/studio";
import type { EvaluationInfo } from "../../../shared/evaluations";
import { PersonalPerformance } from "./PersonalPerformance";
import { Benchmark } from "./rankings/Benchmark";
import { Loading, Source } from "./rankings/Graphic";
import "./rankings.css";

const sections = [
  ["overview", "概览", "概览", LayoutDashboard],
  ["intelligence", "智能指数", "智能", BrainCircuit],
  ["domains", "专业能力", "专业", BriefcaseBusiness],
  ["efficiency", "速度与价格", "效率", Gauge],
  ["personal", "我的实测", "实测", ChartNoAxesCombined],
] as const;
type Section = (typeof sections)[number][0];
const back = () => ui.navigate("chats");

export default function Rankings({ dark }: { dark: boolean }) {
  const [tab, switchTab] = useState<Section>("overview");
  const scroll = useRef<HTMLDivElement>(null);
  const { data, error, loading, reload } = useRemote<EvaluationInfo>("public/rankings");
  const admin = useRuntime((s) => s.admin);
  const updated = data?.date
    ? new Date(data.date).toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
    : "";
  return (
    <div className="library rankings-frame">
      <header className="topbar">
        <MobileMenu />
        <IconButton label="返回当前对话" icon={ArrowLeft} onClick={back} />
        <h1 className="library-title">模型排行榜</h1>
        {tab !== "personal" && !!data?.count && (
          <span className="library-total">{data.count} 个评测版本</span>
        )}
        <div className="top-actions">
          {!!data?.count && tab !== "personal" && (
            <Popover
              align="end"
              className="ranking-reference"
              trigger={<IconButton icon={Info} label="数据来源与评测口径" />}
            >
              <strong>公开评测 · 指数 v{data.version}</strong>
              <p>
                同步于 {updated}，共 {data.count} 个评测版本。此处包含尚未在 MarkAI 开放的型号。
              </p>
              <p>合并推理档位时，每款型号保留当前指标下的最佳成绩。同分并列，缺测项不计入排名。</p>
              <p>
                价格按每百万 Token 计算，输入与输出按 3∶1 估算。高分组取当前筛选结果中综合智能排名前
                25% 的型号。
              </p>
              <Source />
            </Popover>
          )}
          <button className="btn sm" onClick={() => ui.navigate("models")}>
            <Boxes size={15} />
            模型库
          </button>
        </div>
      </header>
      <nav className="rank-sections" aria-label="排行榜分区">
        {sections.map(([id, title, short, Icon]) => (
          <button
            key={id}
            className="row"
            aria-label={title}
            aria-current={id === tab ? "page" : undefined}
            onClick={() => {
              switchTab(id);
              scroll.current?.scrollTo(0, 0);
            }}
          >
            <Icon size={15} />
            <span>{title}</span>
            <small>{short}</small>
          </button>
        ))}
        {tab !== "personal" && updated && (
          <span className="caption">
            指数 v{data?.version} · {updated} 更新
          </span>
        )}
      </nav>
      <div ref={scroll} className="rank-scroll">
        <div className="rank-body">
          {tab === "personal" ? (
            <section className="rank-panel personal-stats">
              <PersonalPerformance />
            </section>
          ) : loading ? (
            <Loading />
          ) : error ? (
            <div className="empty">
              {error}
              <button className="btn" onClick={reload}>
                <RefreshCw size={13} />
                重新加载
              </button>
            </div>
          ) : !data?.count ? (
            <div className="empty">
              暂未同步模型评测。
              {admin && (
                <button className="btn" onClick={() => openAdmin("facilities")}>
                  前往系统服务
                </button>
              )}
            </div>
          ) : (
            <>
              <Benchmark data={data} section={tab} dark={dark} />
              <div className="rank-attribution caption">
                <Source />{" "}
                <span>
                  指数 v{data.version} · {data.count} 个评测版本 · {updated} 同步
                </span>
                <p>
                  评测范围与 MarkAI 模型库不同。图表由 MarkAI 整理，Artificial Analysis
                  未对本站作出背书。
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
