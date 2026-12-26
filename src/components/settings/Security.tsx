import { deviceInfo } from "@/lib/device";
import { Fingerprint, ShieldCheck, MonitorCheck, Laptop2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Copy, Monitor, RefreshCw, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Jump, Section, BadgeText } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { LoadState } from "@/components/studio/LoadState";
import { IconButton, ModalFrame } from "@/components/ui/Controls";
import { SecretField } from "@/components/auth/Access";
import { useRemote } from "@/hooks/useRemote";
import { useRuntime } from "@/stores/runtime";
import { ui } from "@/stores/ui";
import { openSettings } from "@/stores/studio";
import { logout } from "@/lib/session";
import { api, errorText, warn } from "@/lib/api";
import { copy } from "@/lib/actions";
import { Row } from "./Rows";

export function Credentials({ close }: { close: () => void }) {
  const { actor, local, directory } = useRuntime();
  const [busy, pending] = useState(false);
  const [feedback, fail] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!actor) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim().toLowerCase();
    if (form.get("password") !== form.get("confirm")) {
      fail("两次密码不一致，请重新确认");
      return;
    }
    pending(true);
    fail("");
    try {
      await api("auth/password", "POST", {
        email,
        password: form.get("password"),
        current: form.get("current") || undefined,
      });
      useRuntime.setState({ actor: { ...actor, email }, local: false });
      toast.success("已保存登录信息");
      close();
    } catch (e) {
      fail(errorText(e));
    } finally {
      pending(false);
    }
  }
  return (
    <ModalFrame
      title={local ? "设置邮箱和密码" : directory ? "修改密码" : "修改登录信息"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={save} className="credentials-form">
        <p className="caption">
          {local
            ? "保存后将关闭本机自动进入。请记住邮箱和密码，下次使用它们登录。"
            : "更改后，你需要在其他设备上重新登录。"}
        </p>
        <label className="login-entry">
          登录邮箱
          <input
            type="email"
            name="email"
            className="field"
            required
            autoComplete="username"
            maxLength={200}
            defaultValue={actor?.email || ""}
            readOnly={!!directory}
            placeholder="name@example.com"
          />
        </label>
        {!local && <SecretField label="当前密码" name="current" />}
        <SecretField label={local ? "登录密码" : "新密码"} name="password" creating />
        <SecretField label="确认密码" name="confirm" creating />
        {feedback && (
          <div role="alert" className="danger">
            {feedback}
          </div>
        )}
        <footer>
          <button className="btn" type="button" onClick={close} disabled={busy}>
            取消
          </button>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? "保存中…" : "保存登录信息"}
          </button>
        </footer>
      </form>
    </ModalFrame>
  );
}

export function Security() {
  const { actor, local, directory } = useRuntime();
  const [editing, edit] = useState(false);
  if (!actor) return null;
  return (
    <>
      <Section
        title="登录方式"
        icon={Fingerprint}
        tone="blue"
        aside={
          <BadgeText tone={local ? "neutral" : "success"}>
            {local ? "本机访问" : directory ? "站点账号" : "已设置密码"}
          </BadgeText>
        }
      >
        {directory && local ? (
          <Row title="使用站点账号" help="登录后可以同步对话、文件与个人偏好。">
            <button className="btn sm" onClick={() => useRuntime.setState({ auth: "login" })}>
              登录站点账号
            </button>
          </Row>
        ) : (
          <>
            <Row
              title="登录邮箱"
              help={
                local
                  ? "目前仅在本机自动进入工作台。"
                  : "使用邮箱和密码登录，修改登录信息时需验证当前密码。"
              }
            >
              <span className="truncate">{actor.email || "未绑定"}</span>
            </Row>
            <Row
              title="登录密码"
              help={
                local ? "设置完成后可在其他设备上登录此站点。" : "更新密码会撤销其他设备上的登录。"
              }
            >
              <button className="btn sm" onClick={() => edit(true)}>
                <KeyRound size={14} />
                {local ? "设置登录信息" : directory ? "修改密码" : "修改邮箱或密码"}
              </button>
            </Row>
          </>
        )}
      </Section>
      <Section title="账号与访问" icon={ShieldCheck} tone="emerald">
        <Row title="账户身份">
          <span>{{ owner: "站点所有者", admin: "管理员", member: "成员" }[actor.role]}</span>
        </Row>
        <Row title="用户 ID">
          <div className="row caption">
            <span className="truncate latin">{actor.id}</span>
            <IconButton label="复制用户 ID" icon={Copy} size={14} onClick={() => copy(actor.id)} />
          </div>
        </Row>
        <Row title="登录设备" help="查看正在使用此账号的设备，随时退出其他会话。">
          <Jump onClick={() => openSettings("devices")}>管理设备</Jump>
        </Row>
        <Row title="公开分享" help="查看和撤销你创建的只读对话链接。">
          <Jump onClick={() => openSettings("shares")}>管理链接</Jump>
        </Row>
        {!local && (
          <Row title="当前会话">
            <button className="btn sm" onClick={() => void logout()}>
              退出登录
            </button>
          </Row>
        )}
      </Section>
      {editing && <Credentials close={() => edit(false)} />}
    </>
  );
}

type Device = {
  id: string;
  agent: string;
  created: number;
  seen: number;
  expires: number;
  current: boolean;
};

const date = (time: number) =>
  new Date(time).toLocaleString("zh-CN", { dateStyle: "medium", timeStyle: "short" });
export function Devices() {
  const { local, directory } = useRuntime();
  const list = useRemote<Device[]>("auth/devices");
  const current = list.data?.find((d) => d.current);
  const others = list.data?.filter((d) => !d.current) || [];
  const info = deviceInfo(navigator.userAgent);
  const remove = (d: Device) =>
    ui.show({
      type: "confirm",
      title: "退出这台设备？",
      detail: deviceInfo(d.agent).name + " 上的登录将失效，需要再次输入密码。",
      action: "退出设备",
      onConfirm: async () => {
        try {
          await api("auth/devices/" + encodeURIComponent(d.id), "DELETE");
          list.reload();
          toast.success("已退出设备");
        } catch (e) {
          warn(e);
        }
      },
    });
  if (!list.data || list.error) return <LoadState {...list} />;
  return (
    <>
      <Section
        title="当前设备"
        icon={MonitorCheck}
        tone="blue"
        aside={<IconButton label="刷新设备列表" icon={RefreshCw} size={15} onClick={list.reload} />}
      >
        <RecordRow
          title={info.name}
          icon={info.icon}
          description={local ? "本机自动进入" : current && "登录于 " + date(current.created)}
          extra={<BadgeText tone="success">正在使用</BadgeText>}
        >
          {local ? (
            <Jump onClick={() => openSettings("security")}>
              {directory ? "登录站点账号" : "设置密码"}
            </Jump>
          ) : (
            <button className="btn sm" onClick={() => void logout()}>
              退出登录
            </button>
          )}
        </RecordRow>
        {current && (
          <Row
            title="登录有效期"
            help={directory ? "活跃时由站点续期。" : "重新登录后有效期为 30 天。"}
          >
            <span>{date(current.expires)}</span>
          </Row>
        )}
      </Section>
      <Section
        title="其他登录设备"
        icon={Laptop2}
        tone="violet"
        badge={<BadgeText>{others.length}</BadgeText>}
      >
        {others.map((d) => {
          const device = deviceInfo(d.agent);
          return (
            <RecordRow
              key={d.id}
              title={device.name}
              icon={device.icon}
              description={"最近使用 " + date(d.seen)}
            >
              <button className="btn sm" onClick={() => remove(d)}>
                退出设备
              </button>
            </RecordRow>
          );
        })}
        {!others.length && (
          <RecordRow
            title="没有其他设备登录"
            icon={Monitor}
            description="其他浏览器或设备登录后会显示在这里。"
          />
        )}
      </Section>
    </>
  );
}
