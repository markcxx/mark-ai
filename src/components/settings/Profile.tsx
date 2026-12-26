import { ShieldCheck } from "lucide-react";
import { api, warn } from "@/lib/api";
import { useState } from "react";
import {
  Baby,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesColumn,
  Check,
  CircleUserRound,
  CodeXml,
  Compass,
  Copy,
  Globe,
  GraduationCap,
  HandCoins,
  Heart,
  House,
  Image,
  Lightbulb,
  LineChart,
  PaintBucket,
  PenLine,
  Percent,
  Scale,
  Settings,
  Target,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AvatarEditor } from "./AvatarEditor";

import { IconButton, Picker } from "@/components/ui/Controls";
import { Jump, Section } from "@/components/studio/Elements";
import { copy } from "@/lib/actions";
import { setPrefs, useSettings } from "@/stores/settings";
import { useRuntime } from "@/stores/runtime";
import { flush } from "@/lib/sync";
import { openSettings } from "@/stores/studio";
import { Credentials } from "./Security";
import { Row } from "./Rows";
import "@/styles/profile.css";

const domains: [string, LucideIcon][] = [
  ["内容创作", PenLine],
  ["编程与开发", CodeXml],
  ["设计与创意", PaintBucket],
  ["学习与研究", GraduationCap],
  ["商业与战略", ChartNoAxesColumn],
  ["市场与推广", Percent],
  ["产品管理", Target],
  ["销售与客户", HandCoins],
  ["运营与行政", Settings],
  ["人事与人力资源", Users],
  ["金融与法律", Scale],
  ["创作者经济", Image],
  ["投资与财经", LineChart],
  ["家庭与育儿", Baby],
  ["健康与习惯", Heart],
  ["爱好与文化", Compass],
  ["个人生活", House],
];

const zones = [
  ["Asia/Shanghai", "UTC+08:00 · 北京 / 上海"],
  ["Asia/Tokyo", "UTC+09:00 · 东京 / 首尔"],
  ["Asia/Singapore", "UTC+08:00 · 新加坡 / 香港"],
  ["America/Los_Angeles", "UTC-08:00 · 旧金山 / 洛杉矶"],
  ["America/New_York", "UTC-05:00 · 纽约"],
  ["Europe/London", "UTC+00:00 · 伦敦"],
  ["Europe/Berlin", "UTC+01:00 · 柏林 / 巴黎"],
] as const;
const timezones = zones.map(([zone, name]) => {
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
    .formatToParts(new Date())
    .find((part) => part.type === "timeZoneName")?.value;
  return [
    zone,
    (offset === "GMT" ? "UTC+00:00" : offset?.replace("GMT", "UTC")) + " · " + name.split(" · ")[1],
  ] as const;
});

function Interests() {
  const chosen = useSettings((s) => s.interests);
  const [draft, edit] = useState("");
  const [adding, toggle] = useState(false);
  function change(item: string) {
    setPrefs({
      interests: chosen.includes(item) ? chosen.filter((id) => id !== item) : [...chosen, item],
    });
  }
  const options = domains.concat(
    chosen.filter((v) => !domains.some(([key]) => v === key)).map((v) => [v, Lightbulb]),
  );
  return (
    <div className="profile-interests">
      {options.map(([item, Icon]) => (
        <button
          type="button"
          key={item}
          aria-pressed={chosen.includes(item)}
          onClick={() => change(item)}
        >
          <Icon size={12} />
          {item}
        </button>
      ))}
      {adding ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const item = draft.trim();
            if (!item) return;
            if (!chosen.includes(item)) change(item);
            toggle(false);
            edit("");
          }}
        >
          <input
            autoFocus
            aria-label="新兴趣"
            maxLength={14}
            value={draft}
            placeholder="输入兴趣"
            onChange={(e) => edit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                toggle(false);
              }
            }}
          />
          <IconButton
            label="添加兴趣"
            icon={Check}
            size={14}
            type="submit"
            disabled={!draft.trim()}
          />
          <IconButton label="取消添加" icon={X} size={14} onClick={() => toggle(false)} />
        </form>
      ) : (
        <button className="interest-add" onClick={() => toggle(true)}>
          <BriefcaseBusiness size={12} />
          其他领域
        </button>
      )}
    </div>
  );
}

export function Profile() {
  const s = useSettings();
  const { actor, local, directory } = useRuntime();
  const shared = !!directory && !local && !!actor;
  const [saving, setSaving] = useState(false);
  const [age, setAge] = useState(actor?.age?.toString() ?? "");
  const nextAge = age.trim() ? Number(age) : null;
  const ageChanged = shared && nextAge !== (actor?.age ?? null);
  const validAge =
    !ageChanged ||
    (nextAge !== null && Number.isInteger(nextAge) && nextAge >= 6 && nextAge <= 120);
  const [name, setName] = useState(s.userName);
  const [handle, setHandle] = useState(s.userHandle);
  const [bio, setBio] = useState(s.profile);
  const [org, setOrg] = useState(s.organization);
  const [site, setSite] = useState(s.website);
  const [editing, edit] = useState(false);
  const changed =
    ageChanged ||
    name.trim() !== s.userName ||
    bio.trim() !== s.profile ||
    handle.trim() !== s.userHandle ||
    org.trim() !== s.organization ||
    site.trim() !== s.website;
  const validName = name.trim().length >= (shared && name.trim() !== s.userName ? 2 : 1);
  const validHandle =
    handle.trim() === s.userHandle || /^[a-zA-Z0-9._-]{2,28}$/.test(handle.trim());
  const valid = validAge && validName && validHandle;
  async function save() {
    if (!valid || !changed || saving) return;
    setSaving(true);
    try {
      if (shared && (ageChanged || name.trim() !== s.userName || handle.trim() !== s.userHandle)) {
        const username = handle.trim() !== s.userHandle ? handle.trim() : undefined;
        const age = ageChanged && nextAge !== null ? nextAge : undefined;
        await api("auth/profile", "PUT", { name: name.trim(), username, age });
        useRuntime.setState({
          actor: {
            ...actor,
            name: name.trim(),
            username: username ?? actor.username,
            age: age ?? actor.age,
            profileCompleted: age ? true : actor.profileCompleted,
          },
        });
      }
      const syncNickname = s.nickname === s.userName.split(" ")[0];
      setPrefs({
        userName: name.trim(),
        userHandle: handle.trim(),
        profile: bio.trim(),
        organization: org.trim(),
        website: site.trim(),
        ...(syncNickname ? { nickname: name.trim().split(" ")[0] } : {}),
      });
      setName(name.trim());
      setBio(bio.trim());
      setHandle(handle.trim());
      setOrg(org.trim());
      setSite(site.trim());
      try {
        await flush("preferences");
        toast.success("个人资料已保存");
      } catch {
        /* sync presents recovery */
      }
    } catch (e) {
      warn(e);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Section
        title="账户"
        icon={CircleUserRound}
        tone="blue"
        className="account-details"
        aside={
          changed && (
            <button className="btn primary sm" onClick={save} disabled={!valid || saving}>
              保存资料
            </button>
          )
        }
      >
        <AvatarEditor />
        <Row title="全名">
          <input
            className="field"
            aria-label="显示名称"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
            }}
          />
        </Row>
        <Row title="用户名">
          <input
            aria-label="用户名"
            className="field"
            placeholder="未设置"
            value={handle}
            maxLength={28}
            onChange={(e) => setHandle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
          />
          {(!validHandle || !validName) && (
            <span className="caption danger" role="alert">
              {validName
                ? "用户名需 2 至 28 个英文、数字或 ._-"
                : name.trim()
                  ? "全名至少需要 2 个字符"
                  : "全名不能为空"}
            </span>
          )}
        </Row>
        {shared && (
          <Row title="年龄">
            <input
              aria-label="年龄"
              className="field"
              type="number"
              min={6}
              max={120}
              value={age}
              placeholder="选填"
              onChange={(e) => setAge(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void save();
              }}
            />
            {!validAge && (
              <span role="alert" className="caption danger">
                请输入 6 至 120 之间的整数
              </span>
            )}
          </Row>
        )}
        <Row title="自我介绍">
          <input
            aria-label="个人介绍"
            className="field profile-bio"
            placeholder="用一两句话介绍一下你"
            value={bio}
            maxLength={200}
            onChange={(e) => setBio(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
            }}
          />
        </Row>
        <Row title="所在团队">
          <label className="row field input-prefix">
            <Building2 size={14} />
            <input
              aria-label="所在团队"
              value={org}
              maxLength={40}
              placeholder="例如，产品研发中心"
              onChange={(e) => setOrg(e.target.value)}
            />
          </label>
        </Row>
        <Row title="个人主页">
          <label className="row field input-prefix">
            <Globe size={14} />
            <input
              aria-label="个人主页"
              value={site}
              maxLength={80}
              placeholder="https://example.com"
              onChange={(e) => setSite(e.target.value)}
            />
          </label>
        </Row>
        <Row title="所在时区">
          <Picker
            label="所在时区"
            value={s.timezone}
            items={timezones}
            onChange={(timezone) => setPrefs({ timezone })}
          />
        </Row>
        <Row title="兴趣领域">
          <Interests />
        </Row>
      </Section>

      <Section title="账户信息" icon={ShieldCheck} tone="emerald" className="account-details">
        <Row title="登录邮箱">
          <span className="truncate">{actor?.email || "未绑定"}</span>
          <button
            className="btn sm"
            onClick={() =>
              directory && local ? useRuntime.setState({ auth: "login" }) : edit(true)
            }
          >
            {directory
              ? local
                ? "登录站点账号"
                : "修改密码"
              : local
                ? "设置邮箱和密码"
                : "修改登录信息"}
          </button>
        </Row>
        <Row title="用户 ID">
          <div className="row caption">
            <span className="latin truncate">{actor?.id}</span>
            <IconButton label="复制用户 ID" icon={Copy} size={14} onClick={() => copy(actor!.id)} />
          </div>
        </Row>
        <Row title="账户安全">
          <Jump onClick={() => openSettings("security")}>管理登录与设备</Jump>
        </Row>
      </Section>
      {editing && <Credentials close={() => edit(false)} />}
    </>
  );
}
