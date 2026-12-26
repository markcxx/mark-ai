import { LoadState } from "@/components/studio/LoadState";
import { useState } from "react";
import { ChevronRight, Download } from "lucide-react";
import { type AdminEvent, useEvents } from "@/stores/events";
import { copy, dateLabel, saveText, timeLabel } from "@/lib/actions";
import { ModalFrame, Picker } from "@/components/ui/Controls";
import { CollectionBar, EmptyRecords } from "@/components/studio/Collection";
import { BadgeText, PageActions, TextTabs } from "@/components/studio/Elements";

function category(action: string) {
  if (/公告/.test(action)) return "announcement";
  if (/用户|角色|注册|登录/.test(action)) return "account";
  return "service";
}
export function AuditList({ items }: { items: AdminEvent[] }) {
  const [target, set] = useState<AdminEvent | null>(null);
  return (
    <div className="ops-list ops-events">
      <div className="ops-columns">
        <span>操作时间</span>
        <span>操作人</span>
        <span>操作</span>
        <span>变更内容</span>
        <span />
      </div>
      {items.map((e, index) => (
        <button key={e.time + "-" + index} className="ops-entry" onClick={() => set(e)}>
          <time dateTime={new Date(e.time).toISOString()}>
            {dateLabel(e.time)} {timeLabel(e.time)}
          </time>
          <span className="ops-actor">{e.operator}</span>
          <b>{e.action}</b>
          <span className="truncate ops-summary">{e.description}</span>
          <ChevronRight size={14} />
        </button>
      ))}
      {target && (
        <ModalFrame title="操作详情" onClose={() => set(null)}>
          <dl className="modal-body audit-detail">
            <dt>操作时间</dt>
            <dd>{new Date(target.time).toLocaleString("zh-CN", { hour12: false })}</dd>
            <dt>操作人</dt>
            <dd>{target.operator}</dd>
            <dt>操作</dt>
            <dd>{target.action}</dd>
            <dt>变更内容</dt>
            <dd>{target.description}</dd>
          </dl>
          <div className="modal-footer">
            <button
              className="btn"
              onClick={() =>
                copy(
                  [
                    new Date(target.time).toLocaleString("zh-CN"),
                    target.operator,
                    target.action,
                    target.description,
                  ].join(" · "),
                )
              }
            >
              复制记录
            </button>
            <button className="btn primary" onClick={() => set(null)}>
              完成
            </button>
          </div>
        </ModalFrame>
      )}
    </div>
  );
}
export function Audit() {
  const result = useEvents();
  const [days, set] = useState("all");
  const [filter, change] = useState("all");
  const [query, search] = useState("");
  if (!result.data || result.error) return <LoadState {...result} />;
  const events = result.data;
  const list = events.filter(
    (e) =>
      (days === "all" || Date.now() - e.time < +days * 86400000) &&
      (filter === "all" || category(e.action) === filter) &&
      [e.operator, e.action, e.description]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <PageActions
        badge={<BadgeText>{events.length} 条记录</BadgeText>}
        actions={
          <button
            className="btn sm"
            disabled={!list.length}
            onClick={() =>
              saveText(
                JSON.stringify(
                  list.map((row) => ({ ...row, time: new Date(row.time).toISOString() })),
                  null,
                  2,
                ),
                "MarkAI-操作记录.json",
              )
            }
          >
            <Download size={14} />
            导出记录
          </button>
        }
      />
      <TextTabs
        value={filter}
        label="日志分类"
        onChange={change}
        options={[
          ["all", "全部", events.length],
          ["service", "模型服务"],
          ["account", "用户与权限"],
          ["announcement", "公告"],
        ]}
      />
      <CollectionBar query={query} search={search} label="搜索操作人、操作或变更内容">
        <Picker
          label="日志时间"
          items={[
            ["all", "全部时间"],
            ["1", "最近 24 小时"],
            ["7", "最近 7 天"],
            ["30", "最近 30 天"],
          ]}
          value={days}
          onChange={set}
        />
      </CollectionBar>
      <AuditList items={list} />
      {!list.length ? (
        <EmptyRecords
          label="暂无操作"
          clear={
            !events.length
              ? undefined
              : () => {
                  search("");
                  set("all");
                  change("all");
                }
          }
        />
      ) : (
        <p className="studio-note">已显示 {list.length} 条记录，最多显示最近 2,000 条。</p>
      )}
    </>
  );
}
