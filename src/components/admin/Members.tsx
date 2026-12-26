import { useRuntime } from "@/stores/runtime";
import { useRemote } from "@/hooks/useRemote";
import { LoadState } from "@/components/studio/LoadState";
import { Section, BadgeText as Status } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { openSettings } from "@/stores/studio";
import { warn } from "@/lib/api";
import { UsersRound, ShieldCheck } from "lucide-react";
import { Row } from "../settings/Rows";
import { RegistrationPanel } from "./RegistrationPanel";
import { useState } from "react";
import { Ellipsis, Download, Settings, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { roles, saveMember, useMembers, type Member } from "@/stores/members";
import { uid } from "@/lib/id";
import { saveText, timeLabel, dateLabel } from "@/lib/actions";
import { MemberResources } from "./MemberResources";
import { Menu, MenuItem, IconButton, ModalFrame, Picker, Toggle } from "@/components/ui/Controls";
import { Avatar } from "@/components/ui/Identity";
import { CollectionBar, EditForm, EmptyRecords } from "@/components/studio/Collection";
import { BadgeText, PageActions, TextTabs } from "@/components/studio/Elements";

function EditMember({
  original,
  members,
  reload,
  close,
}: {
  original?: Member;
  members: Member[];
  reload: () => void;
  close: () => void;
}) {
  const [draft, change] = useState<Member>(
    () =>
      original ?? {
        name: "",
        email: "",
        id: uid(),
        role: "member",
        enabled: true,
        seen: 0,
      },
  );
  const { actor, directory } = useRuntime();
  const own = draft.role === "owner" || actor?.id === draft.id;
  const [password, setPassword] = useState("");
  const [saving, pending] = useState(false);
  const used = members.some(
    (m) => m.id !== draft.id && m.email.toLowerCase() === draft.email.trim().toLowerCase(),
  );
  const save = async () => {
    pending(true);
    try {
      await saveMember({ ...draft, name: draft.name.trim(), email: draft.email.trim() }, password);
      toast.success(original ? "已更新用户信息" : "已添加用户");
      reload();
      close();
    } catch (e) {
      warn(e);
    } finally {
      pending(false);
    }
  };
  return (
    <ModalFrame title={original ? "编辑用户" : "添加用户"} onClose={close}>
      <EditForm
        close={close}
        save={save}
        disabled={
          saving ||
          !draft.name.trim() ||
          !draft.email.trim() ||
          used ||
          ((!original || !!password) && password.length < 10)
        }
        action={original ? "保存更改" : "添加用户"}
      >
        {original ? (
          <div className="member-profile row">
            <MemberFace member={draft} />
            <div className="flex-one">
              <strong className="truncate">{draft.name}</strong>
              <p className="caption truncate">{draft.email}</p>
            </div>
          </div>
        ) : (
          <>
            <label>
              姓名
              <input
                required
                className="field"
                maxLength={30}
                value={draft.name}
                placeholder="用户名称"
                onChange={(e) => change({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              邮箱
              <input
                required
                type="email"
                className="field"
                maxLength={80}
                value={draft.email}
                placeholder="name@example.com"
                onChange={(e) => change({ ...draft, email: e.target.value })}
              />
              {used && (
                <span role="alert" className="danger">
                  该邮箱已在用户列表中
                </span>
              )}
            </label>
          </>
        )}
        {!directory && (
          <label>
            {original ? "重置密码（可选）" : "初始密码"}
            <input
              type="password"
              minLength={10}
              maxLength={180}
              autoComplete="new-password"
              value={password}
              required={!original}
              className="field"
              onChange={(e) => setPassword(e.target.value)}
              placeholder={original ? "留空以保留原有密码" : "至少 10 个字符"}
            />
          </label>
        )}
        <div className="joined-field">
          角色
          {own || actor?.role !== "owner" ? (
            <span className="caption">{roles[draft.role]}</span>
          ) : (
            <Picker
              label="用户角色"
              value={draft.role}
              items={[
                ["admin", "管理员"],
                ["member", "成员"],
              ]}
              onChange={(role) => change({ ...draft, role })}
            />
          )}
        </div>
        {!own && (
          <div className="row spread">
            允许访问工作台
            <Toggle
              label="允许访问工作台"
              value={draft.enabled}
              onChange={(enabled) => change({ ...draft, enabled })}
            />
          </div>
        )}
      </EditForm>
    </ModalFrame>
  );
}
function MemberFace({ member }: { member: Member }) {
  const me = useRuntime((s) => s.actor?.id);
  if (member.id === me) return <Avatar size={32} />;
  return (
    <span className="member-face" aria-hidden>
      {member.name.includes(" ")
        ? member.name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .slice(0, 2)
        : member.name.slice(0, 1)}
    </span>
  );
}
export function Members() {
  const preview = useRuntime((s) => !!s.directory && s.local);
  return preview ? <PreviewUsers /> : <DirectoryList />;
}
function PreviewUsers() {
  const info = useRemote<{ total: number }>("admin/directory");
  return (
    <>
      <Section title="站点用户" icon={UsersRound} tone="blue" aside={<Status>已连接</Status>}>
        {info.data ? (
          <RecordRow
            title={"已连接 · " + info.data.total + " 个账号"}
            icon={ShieldCheck}
            description="成员可使用邮箱密码或关联账号登录，在此管理角色和访问权限。"
          />
        ) : (
          <LoadState {...info} />
        )}
        <Row
          title="验证管理员身份"
          help="本机预览只显示用户总数。登录站点管理员账号后，可查看与管理成员。"
        >
          <button className="btn primary" onClick={() => useRuntime.setState({ auth: "login" })}>
            登录站点账号
          </button>
        </Row>
      </Section>
    </>
  );
}
function DirectoryList() {
  const result = useMembers();
  const { members: items = [] } = result;
  const { directory, actor } = useRuntime();
  const [query, search] = useState("");
  const [filter, choose] = useState("all");
  const [resources, inspect] = useState<Member | null>(null);
  const [target, edit] = useState<Member | "new" | null>(null);
  if (!result.members || result.error) return <LoadState {...result} />;
  const canEdit = (m: Member) =>
    actor?.id !== m.id && m.role !== "owner" && (m.role === "member" || actor?.role === "owner");
  const accept = (m: Member, scope: string) =>
    scope === "all" ||
    (scope === "admins" ? m.role !== "member" : scope === "active" ? m.enabled : !m.enabled);
  const count = (name: string) => items.filter((m) => accept(m, name)).length;
  const list = items.filter(
    (m) =>
      accept(m, filter) &&
      [m.email, m.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <RegistrationPanel />
      <PageActions
        badge={<BadgeText>{items.length} 名成员</BadgeText>}
        actions={
          <button
            className="btn sm"
            disabled={!list.length}
            onClick={() => saveText(JSON.stringify(list, null, 2), "MarkAI-用户.json")}
          >
            <Download size={14} />
            导出列表
          </button>
        }
      />
      <TextTabs
        label="用户状态"
        value={filter}
        onChange={choose}
        options={[
          ["all", "全部", items.length],
          ["active", "正常", count("active")],
          ["off", "已停用", count("off")],
          ["admins", "管理员", count("admins")],
        ]}
      />
      <CollectionBar
        label="搜索姓名或邮箱"
        query={query}
        search={search}
        add={directory ? undefined : ["添加用户", () => edit("new")]}
      ></CollectionBar>
      <div className="ops-list ops-members">
        <div className="ops-columns">
          <span>用户</span>
          <span>角色</span>
          <span>最近活跃</span>
          <span>状态</span>
        </div>
        {list.map((m) => (
          <div className="ops-entry" key={m.id}>
            <button
              className="ops-name row"
              disabled={!canEdit(m) && m.id !== actor?.id}
              onClick={() => (m.id === actor?.id ? openSettings("personal") : edit(m))}
            >
              <MemberFace member={m} />
              <span className="flex-one">
                <b className="truncate">{m.name}</b>
                <small className="truncate">{m.email}</small>
              </span>
            </button>
            <span className="ops-role">{roles[m.role]}</span>
            <span className="ops-seen">
              {m.id === actor?.id
                ? "当前登录"
                : !m.seen
                  ? "尚未登录"
                  : dateLabel(m.seen) + " " + timeLabel(m.seen)}
            </span>
            <div className="ops-actions row">
              <BadgeText tone={m.enabled ? "success" : "neutral"}>
                {m.enabled ? "正常" : "停用"}
              </BadgeText>
              {canEdit(m) && (
                <Menu
                  align="end"
                  trigger={<IconButton label={m.name + "的管理选项"} icon={Ellipsis} size={16} />}
                >
                  <MenuItem icon={Settings} onSelect={() => edit(m)}>
                    编辑用户
                  </MenuItem>
                  <MenuItem icon={FolderOpen} onSelect={() => inspect(m)}>
                    设备与数据
                  </MenuItem>
                </Menu>
              )}
            </div>
          </div>
        ))}
        {!list.length && (
          <EmptyRecords
            label="暂无用户"
            clear={() => {
              choose("all");
              search("");
            }}
          />
        )}
      </div>
      {resources && <MemberResources member={resources} close={() => inspect(null)} />}
      {target && (
        <EditMember
          original={target === "new" ? undefined : target}
          members={items}
          reload={result.reload}
          close={() => edit(null)}
        />
      )}
    </>
  );
}
