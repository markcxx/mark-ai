import { useState } from "react";
import { ArrowLeft, Check, Copy, Inbox, RefreshCw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { api, warn } from "@/lib/api";
import { copy } from "@/lib/actions";
import type { useRemote } from "@/hooks/useRemote";
import { LoadState } from "@/components/studio/LoadState";
import { BadgeText } from "@/components/studio/Elements";
import { IconButton, ModalFrame, Picker } from "@/components/ui/Controls";
import {
  applicationLabels,
  type Application,
  type RegistrationSettings,
} from "../../../shared/registration";

type Action = "invite" | "revoke" | "reject";
type Invitation = { url?: string; expiresAt?: string; delivery?: "manual" | "sent" | "failed" };
const date = (value: string) =>
  new Date(value).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
function Status({ entry }: { entry: Application }) {
  return (
    <BadgeText
      tone={
        entry.status === "pending"
          ? "orange"
          : entry.status === "invited"
            ? "blue"
            : entry.status === "registered"
              ? "success"
              : "neutral"
      }
    >
      {applicationLabels[entry.status] ?? entry.status}
    </BadgeText>
  );
}

function Detail({
  entry,
  policy,
  refresh,
}: {
  entry: Application;
  policy: RegistrationSettings;
  refresh: () => void;
}) {
  const [note, edit] = useState(entry.note ?? "");
  const [sending, lock] = useState(false);
  const [result, set] = useState<Invitation>();
  const [confirm, ask] = useState<Action>();
  const canSend = policy.mode === "waitlist";
  const automatic = policy.emailInvites && policy.mail;
  const active = entry.status === "invited";
  const inviteText = active
    ? automatic
      ? "重新发送邀请"
      : "重新生成邀请"
    : automatic
      ? "通过并发送邀请"
      : "通过并生成邀请";
  const descriptions = {
    invite: active
      ? "重新发出邀请会立即停用上一条链接。"
      : automatic
        ? "将发送一封包含专属注册链接的邀请邮件。"
        : "生成后请复制链接并交给申请人。",
    revoke: "撤销后，原邀请链接将立即失效。",
    reject: "拒绝后，申请人可以再次提交申请。",
  };
  async function act(action: Action) {
    if (!confirm) {
      ask(action);
      return;
    }
    lock(true);
    try {
      const data = await api<Invitation>("admin/waitlist", "PUT", {
        id: entry.id,
        action,
        note,
        updated: entry.updated,
      });
      set(data.url ? data : undefined);
      ask(undefined);
      if (!data.url) toast.success(action === "reject" ? "已拒绝申请" : "已撤销邀请");
      refresh();
    } catch (error) {
      warn(error);
    } finally {
      lock(false);
    }
  }
  const labels = {
    revoke: "确认撤销",
    reject: "确认拒绝",
    invite: automatic ? "确认发送" : "确认生成",
  };
  return (
    <div className="application-detail">
      <header className="row spread">
        <strong>{entry.name || "未填写姓名"}</strong>
        <Status entry={entry} />
      </header>
      <div className="row">
        <span className="application-email">{entry.email}</span>
        <IconButton label="复制邮箱" icon={Copy} size={14} onClick={() => copy(entry.email)} />
      </div>
      <span className="caption">申请于 {date(entry.time)}</span>
      <div className="application-message">{entry.message || "申请人没有填写说明"}</div>
      {entry.expires && (
        <p className="caption">
          {entry.sent ? "发送于 " + date(entry.sent) + " · " : ""}
          {entry.status === "expired" ? "已过期" : "有效期至"} {date(entry.expires)}
        </p>
      )}
      {entry.status === "registered" ? (
        <>{entry.note && <p className="caption">审核备注 · {entry.note}</p>}</>
      ) : (
        <>
          <label className="stack">
            审核备注 <small className="caption">仅管理员可见，随操作保存</small>
            <textarea
              className="field"
              rows={2}
              maxLength={500}
              value={note}
              disabled={sending}
              onChange={(e) => edit(e.target.value)}
              placeholder="记录审核原因（选填）"
            />
          </label>
          {result?.url && (
            <div role="status" className="application-result">
              <strong>
                {result.delivery === "failed"
                  ? "邮件未能发送，请手动复制链接"
                  : result.delivery === "sent"
                    ? "已发送邀请邮件"
                    : "邀请链接已生成"}
              </strong>
              <p>离开后无法再次查看本链接。</p>
              <div className="row">
                <input
                  className="field flex-one"
                  aria-label="邀请链接"
                  readOnly
                  value={result.url}
                  onFocus={(e) => e.target.select()}
                />
                <button className="btn sm" onClick={() => copy(result.url!)}>
                  <Copy size={13} />
                  复制邀请
                </button>
              </div>
            </div>
          )}
          {!canSend && <p className="caption">启用等候名单后可发出邀请。</p>}
          {confirm ? (
            <div className="application-confirm">
              <p>{descriptions[confirm]}</p>
              <div className="row">
                <button className="btn" disabled={sending} onClick={() => ask(undefined)}>
                  取消
                </button>
                <button
                  className={confirm === "invite" ? "btn primary" : "btn danger"}
                  disabled={sending}
                  onClick={() => act(confirm)}
                >
                  {sending ? "处理中…" : labels[confirm]}
                </button>
              </div>
            </div>
          ) : (
            <div className="application-actions row">
              {active ? (
                <button className="btn" onClick={() => act("revoke")}>
                  撤销邀请
                </button>
              ) : (
                entry.status !== "rejected" && (
                  <button className="btn" onClick={() => act("reject")}>
                    拒绝
                  </button>
                )
              )}
              {canSend && (
                <button className="btn primary" onClick={() => act("invite")}>
                  <Check size={14} />
                  {inviteText}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ReviewApplications({
  list,
  policy,
  close,
}: {
  list: ReturnType<typeof useRemote<Application[]>>;
  policy: RegistrationSettings;
  close: () => void;
}) {
  const [search, edit] = useState("");
  const [filter, choose] = useState("all");
  const [id, select] = useState("");
  const rows = (list.data ?? [])
    .filter(
      (e) =>
        (filter === "all" || filter === e.status) &&
        [e.name, e.email, e.message].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  const entry = rows.find((e) => e.id === id) ?? rows[0];
  const filters = [
    ["all", "全部状态"] as const,
    ...Object.entries(applicationLabels)
      .filter(([status]) => list.data?.some((e) => e.status === status) || status === filter)
      .map(([key, name]) => [key, name] as const),
  ];
  function refresh() {
    if (entry) select(entry.id);
    choose("all");
    list.reload();
  }
  return (
    <ModalFrame
      title="注册申请"
      wide
      className="application-modal"
      autoFocus={false}
      onClose={close}
    >
      <div className="application-controls row">
        <label className="field row">
          <Search size={15} />
          <input
            aria-label="搜索注册申请"
            placeholder="搜索姓名、邮箱"
            value={search}
            onChange={(e) => {
              edit(e.target.value);
              select("");
            }}
          />
          {search && (
            <IconButton
              icon={X}
              label="清空搜索"
              onClick={() => {
                edit("");
                select("");
              }}
            />
          )}
        </label>
        <Picker
          label="申请状态"
          items={filters}
          value={filter}
          onChange={(v) => {
            choose(v);
            select("");
          }}
        />
        <IconButton
          label="刷新申请"
          icon={RefreshCw}
          disabled={list.loading}
          onClick={list.reload}
        />
      </div>
      {!list.data || list.error ? (
        <LoadState {...list} />
      ) : !entry ? (
        <div className="empty">
          <Inbox />
          {list.data.length ? "没有匹配的申请" : "还没有注册申请"}
        </div>
      ) : (
        <div className="application-split" data-detail={!!id}>
          <div className="application-list">
            {rows.map((row) => (
              <button
                key={row.id}
                aria-pressed={row.id === entry.id}
                onClick={() => select(row.id)}
              >
                <span className="row spread">
                  <strong className="truncate">{row.name || row.email}</strong>
                  <Status entry={row} />
                </span>
                <span className="truncate caption">{row.email}</span>
              </button>
            ))}
          </div>
          <div className="application-view">
            <button className="plain-btn" onClick={() => select("")}>
              <ArrowLeft size={14} />
              返回申请列表
            </button>
            <Detail key={entry.id} entry={entry} policy={policy} refresh={refresh} />
          </div>
        </div>
      )}
    </ModalFrame>
  );
}
