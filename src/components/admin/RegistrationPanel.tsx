import { useState } from "react";
import {
  ChevronRight,
  Copy,
  Lock,
  MailCheck,
  Settings2,
  ShieldCheck,
  UserRoundCheck,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { api, warn } from "@/lib/api";
import { copy } from "@/lib/actions";
import { useRuntime } from "@/stores/runtime";
import { useRemote } from "@/hooks/useRemote";
import { Section, BadgeText } from "@/components/studio/Elements";
import { LoadState } from "@/components/studio/LoadState";
import { ModalFrame, Toggle } from "@/components/ui/Controls";
import { Row } from "../settings/Rows";
import {
  registrationLabels,
  type RegistrationSettings,
  type Application,
} from "../../../shared/registration";
import { ReviewApplications } from "./ReviewApplications";
import "./registration.css";

const modes = [
  ["waitlist", UserRoundCheck, "先提交申请，审核通过后凭邮件邀请注册。"],
  ["open", UsersRound, "允许新用户通过邮箱验证或第三方授权创建账号。"],
  ["closed", Lock, "暂停申请与注册，已有账号仍可登录。"],
] as const;

function RegistrationEditor({
  initial,
  close,
  saved,
}: {
  initial: RegistrationSettings;
  close: () => void;
  saved: (data: RegistrationSettings) => void;
}) {
  const [draft, set] = useState(initial);
  const [hours, setHours] = useState(String(initial.inviteHours));
  const [busy, lock] = useState(false);
  const [confirm, ask] = useState(false);
  const extra = draft.mode === "waitlist";
  const opening = draft.mode === "open" && initial.mode !== "open";
  const valid = Number.isInteger(Number(hours)) && Number(hours) >= 1 && Number(hours) <= 720;
  async function submit() {
    if (opening && !confirm) {
      ask(true);
      return;
    }
    lock(true);
    try {
      const result = await api<RegistrationSettings>("admin/registration", "PUT", {
        ...draft,
        inviteHours: extra ? Number(hours) : initial.inviteHours,
      });
      saved(result);
      toast.success("已保存注册设置");
      close();
    } catch (e) {
      warn(e);
    } finally {
      lock(false);
    }
  }
  return (
    <ModalFrame
      title="注册设置"
      onClose={() => {
        if (!busy) close();
      }}
      autoFocus={false}
      className="registration-modal"
    >
      <div className="modal-body">
        <div role="group" aria-label="注册方式" className="registration-modes">
          {modes.map(([id, Icon, description]) => (
            <button
              className="registration-mode"
              key={id}
              disabled={busy}
              aria-label={registrationLabels[id]}
              aria-pressed={id === draft.mode}
              onClick={() => {
                set({ ...draft, mode: id });
                ask(false);
              }}
            >
              <Icon size={18} />
              <span>
                <strong>{registrationLabels[id]}</strong>
                <small>{description}</small>
              </span>
              <i aria-hidden />
            </button>
          ))}
        </div>
        {extra && (
          <div className="registration-options">
            <Row title="邀请有效期" help="从发出邀请时算起，仅对新链接生效。">
              <label className="row">
                <input
                  className="field"
                  type="number"
                  aria-label="邀请有效期"
                  min="1"
                  max="720"
                  step="1"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                />
                小时
              </label>
            </Row>
            {!valid && (
              <div role="alert" className="danger">
                请输入 1 至 720 之间的整数。
              </div>
            )}
            <Row title="申请说明必填" help="要求申请人填写使用场景。">
              <Toggle
                label="申请说明必填"
                value={draft.requireMessage}
                onChange={(requireMessage) => set({ ...draft, requireMessage })}
              />
            </Row>
            <Row
              title="新申请邮件提醒"
              help={
                !draft.hasRecipients ? "站点未设置管理员收件地址。" : "收到新申请时通知站点管理员。"
              }
            >
              <Toggle
                label="新申请邮件提醒"
                value={draft.notifyAdmins}
                disabled={!draft.mail || !draft.hasRecipients}
                onChange={(notifyAdmins) => set({ ...draft, notifyAdmins })}
              />
            </Row>
            <Row title="审核通过后发送邀请" help="关闭后需手动复制邀请链接交给申请人。">
              <Toggle
                label="审核通过后发送邀请"
                value={draft.emailInvites}
                disabled={!draft.mail}
                onChange={(emailInvites) => set({ ...draft, emailInvites })}
              />
            </Row>
          </div>
        )}
        {draft.mode !== "closed" && !draft.mail && (
          <p className="registration-warning">邮件服务未配置，注册验证码将无法送达。</p>
        )}
        {confirm && (
          <p className="registration-warning" role="alert">
            确认开放注册？保存后，新用户可以跳过等候名单直接创建账号。
          </p>
        )}
      </div>
      <footer className="modal-footer">
        <button className="btn" disabled={busy} onClick={close}>
          取消
        </button>
        <button className="btn primary" disabled={busy || (extra && !valid)} onClick={submit}>
          {busy ? "正在保存…" : confirm ? "确认开放注册" : "保存设置"}
        </button>
      </footer>
    </ModalFrame>
  );
}

export function RegistrationPanel() {
  const { actor, directory } = useRuntime();
  const policy = useRemote<RegistrationSettings>("admin/registration");
  const list = useRemote<Application[]>("admin/waitlist");
  const [view, show] = useState<"policy" | "review" | null>(null);
  const data = policy.data;
  const pending = list.data?.filter((r) => r.status === "pending").length ?? 0;
  const status = data?.mode;
  const close = () => show(null);
  function saved(result: RegistrationSettings) {
    policy.setData(result);
    useRuntime.setState({
      registration: result.mode === "open",
      directory: directory
        ? { ...directory, mode: result.mode, requireMessage: result.requireMessage }
        : null,
    });
  }
  return (
    <Section
      title="注册与邀请"
      icon={ShieldCheck}
      className="admission-section"
      tone="blue"
      badge={
        status ? (
          <BadgeText tone={status === "waitlist" ? "blue" : "neutral"}>
            {registrationLabels[status]}
          </BadgeText>
        ) : undefined
      }
      aside={
        actor?.role === "owner" && data ? (
          <button className="btn sm" onClick={() => show("policy")}>
            <Settings2 size={14} />
            注册设置
          </button>
        ) : undefined
      }
    >
      {policy.error || !data ? (
        <LoadState {...policy} />
      ) : (
        <>
          {status === "waitlist" && (
            <Row
              title="等候名单申请入口"
              help={"审核通过后，邀请链接在 " + data.inviteHours + " 小时内有效。"}
            >
              <button className="btn sm" onClick={() => copy(location.origin + "/waitlist")}>
                <Copy size={13} />
                复制申请链接
              </button>
            </Row>
          )}
          {status !== "waitlist" && (
            <p className="registration-intro">{modes.find((x) => x[0] === status)?.[2]}</p>
          )}
          <button
            className="registration-inbox"
            onClick={() => {
              list.reload();
              show("review");
            }}
          >
            <MailCheck size={17} />
            注册申请
            {!!pending && <BadgeText tone="orange">{pending} 待审核</BadgeText>}
            <span className="caption">
              {list.error
                ? "重新加载"
                : list.loading
                  ? "加载中…"
                  : "共 " + (list.data?.length ?? 0) + " 条"}
            </span>
            <ChevronRight size={15} />
          </button>
          {view === "policy" && <RegistrationEditor initial={data} saved={saved} close={close} />}
          {view === "review" && <ReviewApplications list={list} policy={data} close={close} />}
        </>
      )}
    </Section>
  );
}
