import { useState } from "react";
import { UserRoundPlus, Mail, Link, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, warn, type DirectoryInfo } from "@/lib/api";
import { copy } from "@/lib/actions";
import { useRuntime } from "@/stores/runtime";
import { openSettings } from "@/stores/studio";
import { ui } from "@/stores/ui";
import { useRemote } from "@/hooks/useRemote";
import { Jump, Section, BadgeText } from "@/components/studio/Elements";
import { LoadState } from "@/components/studio/LoadState";
import { RecordRow } from "@/components/studio/RecordRow";
import { ModalFrame, Segments, Toggle } from "@/components/ui/Controls";
import { Row } from "../settings/Rows";

type Entry = {
  id: string;
  name: string | null;
  email: string;
  status: string;
  message: string | null;
  time: string;
};
const names: Record<string, string> = {
  pending: "待审核",
  invited: "已邀请",
  approved: "已通过",
  registered: "已注册",
  rejected: "已拒绝",
};
function Waitlist({ close }: { close: () => void }) {
  const list = useRemote<Entry[]>("admin/waitlist");
  const [link, setLink] = useState("");
  const [busy, lock] = useState(false);
  async function review(entry: Entry, action: "reject" | "invite" | "revoke") {
    lock(true);
    try {
      const result = await api<{ path?: string }>("admin/waitlist", "PUT", {
        id: entry.id,
        action,
      });
      setLink(result.path ? location.origin + result.path : "");
      list.reload();
    } catch (e) {
      warn(e);
    } finally {
      lock(false);
    }
  }
  return (
    <ModalFrame title="注册申请" onClose={close} wide>
      <div className="modal-body">
        {link && (
          <div className="stack">
            <p>邀请链接只显示一次，请复制后交给申请人。</p>
            <div className="row">
              <input
                className="field flex-one"
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
                aria-label="邀请链接"
              />
              <button className="btn" onClick={() => copy(link)}>
                <Link size={14} />
                复制邀请
              </button>
            </div>
          </div>
        )}
        {!list.data || list.error ? (
          <LoadState {...list} />
        ) : !list.data.length ? (
          <div className="empty">还没有注册申请</div>
        ) : (
          list.data.map((entry) => (
            <RecordRow
              key={entry.id}
              icon={Mail}
              title={entry.name || entry.email}
              extra={<BadgeText>{names[entry.status] || entry.status}</BadgeText>}
              description={[entry.email, entry.message].filter(Boolean).join(" · ")}
            >
              {entry.status !== "registered" &&
                (entry.status === "invited" ? (
                  <button
                    className="btn sm"
                    disabled={busy}
                    onClick={() => review(entry, "revoke")}
                  >
                    撤销邀请
                  </button>
                ) : (
                  <>
                    {entry.status !== "rejected" && (
                      <button
                        className="btn sm"
                        disabled={busy}
                        onClick={() => review(entry, "reject")}
                      >
                        拒绝
                      </button>
                    )}
                    <button
                      className="btn primary sm"
                      disabled={busy}
                      onClick={() => review(entry, "invite")}
                    >
                      生成邀请
                    </button>
                  </>
                ))}
            </RecordRow>
          ))
        )}
      </div>
      <div className="modal-footer">
        <button className="btn" onClick={close}>
          完成
        </button>
      </div>
    </ModalFrame>
  );
}
export function RegistrationPanel() {
  const { actor, directory, local, registration } = useRuntime();
  const [open, toggle] = useState(false);
  async function change(mode: DirectoryInfo["mode"]) {
    try {
      const data = await api<{ enabled: boolean }>(
        "admin/registration",
        "PUT",
        directory ? { mode } : { enabled: mode === "open" },
      );
      useRuntime.setState({
        registration: data.enabled,
        directory: directory ? { ...directory, mode } : null,
      });
      toast.success("已更新注册方式");
    } catch (e) {
      warn(e);
    }
  }
  return (
    <div style={{ marginBottom: 24 }}>
      <Section
        title="账号准入"
        icon={ShieldCheck}
        tone="blue"
        aside={
          directory && (
            <button className="btn sm" onClick={() => toggle(true)}>
              <UserRoundPlus size={15} />
              注册申请
            </button>
          )
        }
      >
        {actor?.role === "owner" && (
          <Row
            title="注册方式"
            help={
              local
                ? "先为站点所有者设置密码，即可开放注册。"
                : "只影响此工作台的新用户，已有账号仍可正常登录。"
            }
          >
            {local ? (
              <Jump onClick={() => openSettings("security")}>设置密码</Jump>
            ) : directory ? (
              <Segments
                label="注册方式"
                value={directory.mode}
                items={[
                  ["open", "开放"],
                  ["waitlist", "邀请"],
                  ["closed", "关闭"],
                ]}
                onChange={(mode) =>
                  ui.show({
                    type: "confirm",
                    title: "更新注册方式？",
                    detail:
                      "将当前工作台切换为" +
                      { open: "开放注册", waitlist: "邀请注册", closed: "关闭注册" }[mode] +
                      "。",
                    action: "确认更改",
                    onConfirm: () => change(mode),
                  })
                }
              />
            ) : (
              <Toggle
                label="开放注册"
                value={registration}
                onChange={(enabled) => change(enabled ? "open" : "closed")}
              />
            )}
          </Row>
        )}
        {actor?.role !== "owner" && (
          <Row title="注册方式">
            <BadgeText>
              {registration ? "开放注册" : directory?.mode === "waitlist" ? "邀请注册" : "已关闭"}
            </BadgeText>
          </Row>
        )}
      </Section>
      {open && <Waitlist close={() => toggle(false)} />}
    </div>
  );
}
