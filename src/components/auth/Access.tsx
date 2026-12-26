import { useState, useEffect, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { Github } from "lucide-react";
import { SiteNotice } from "@/components/shell/SiteNotice";
import { Brand } from "@/components/ui/Identity";
import { IconButton } from "@/components/ui/Controls";
import { api, errorText } from "@/lib/api";
import { localPath, dismissLogin } from "@/lib/session";
import { useRuntime } from "@/stores/runtime";
import "@/styles/access.css";

export function SecretField({
  label,
  name,
  creating = false,
}: {
  label: string;
  name: string;
  creating?: boolean;
}) {
  const [visible, set] = useState(false);
  const site = useRuntime((s) => s.directory);
  return (
    <div className="login-entry">
      <label htmlFor={"access-" + name}>{label}</label>
      <div className="secret-wrap">
        <input
          className="field"
          type={visible ? "text" : "password"}
          id={"access-" + name}
          name={name}
          autoComplete={creating ? "new-password" : "current-password"}
          required
          maxLength={site && creating ? 64 : 180}
          minLength={creating ? (site ? 8 : 10) : 1}
          placeholder={creating ? (site ? "8 至 64 个字符" : "至少 10 个字符") : "输入当前密码"}
        />
        <IconButton
          type="button"
          label={visible ? "隐藏密码" : "显示密码"}
          icon={visible ? EyeOff : Eye}
          size={16}
          onClick={() => set(!visible)}
        />
      </div>
    </div>
  );
}

const screens = {
  login: ["欢迎回来", "使用你的 MarkAI 账户继续对话。", "登录"],
  register: ["创建你的账户", "注册后可以保存对话、文件与个人设置。", "注册并登录"],
  forgot: ["找回密码", "填写登录邮箱，获取密码重置链接。", "发送重置链接"],
  reset: ["设置新密码", "更新后需要在其他设备上重新登录。", "更新密码"],
  waitlist: ["申请加入", "填写邮箱，向站点管理员申请邀请。", "提交申请"],
};
type Screen = keyof typeof screens;
export default function Access() {
  const { auth, registration, directory } = useRuntime();
  const query = new URLSearchParams(location.search);
  const invitation = query.get("invite") || query.get("invitation") || undefined;
  const [screen, select] = useState<Screen>(() => {
    if (directory && location.pathname === "/reset" && query.has("token")) return "reset";
    if (directory && location.pathname === "/forgot") return "forgot";
    if (
      directory?.mode === "waitlist" &&
      !invitation &&
      ["/waitlist", "/register"].includes(location.pathname)
    )
      return "waitlist";
    return auth === "register" && (registration || invitation) ? "register" : "login";
  });
  const [feedback, fail] = useState(
    query.has("error") ? "登录或验证未完成，请重试或改用邮箱登录。" : "",
  );
  const [pending, setPending] = useState(false);
  const [notice, hint] = useState("");
  const [address, setAddress] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [illustration] = useState(
    () => ["wave", "sparkles", "smile"][Math.floor(Math.random() * 3)],
  );
  const creating = screen === "register";
  const access = screen === "login";
  const [title, description, action] = screens[screen];
  const providers = directory?.providers ?? [];
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  useEffect(() => {
    if (!invitation || !directory) return;
    const ac = new AbortController();
    api<{ email: string }>(
      "waitlist/invitations/" + encodeURIComponent(invitation),
      "GET",
      undefined,
      ac.signal,
    )
      .then((data) => setAddress(data.email))
      .catch((e) => {
        if (!ac.signal.aborted) fail(errorText(e));
      });
    return () => ac.abort();
  }, [invitation, directory]);
  function change(view: Screen, message = "") {
    select(view);
    fail("");
    hint(message);
  }
  async function run(fn: () => Promise<void>) {
    setPending(true);
    fail("");
    hint("");
    try {
      await fn();
    } catch (e) {
      fail(errorText(e));
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      if (screen === "waitlist") {
        await api("waitlist", "POST", { ...data, fullName: data.name });
        change("login", "申请已提交，请等待管理员审核。");
        return;
      }
      if (screen === "forgot") {
        await api("auth/forgot", "POST", { email: address });
        change("login", "如果邮箱已注册，你会收到一封重置邮件。");
        return;
      }
      if (screen === "reset") {
        if (data.password !== data.confirm) {
          fail("两次输入的密码不一致");
          return;
        }
        await api("auth/reset", "POST", { newPassword: data.password, token: query.get("token") });
        history.replaceState(null, "", "/login");
        change("login", "密码已更新，请重新登录。");
        return;
      }
      await api("auth/" + screen, "POST", { ...data, invitation });
      const next = ["/login", "/register", "/reset", "/forgot", "/waitlist"].includes(
        location.pathname,
      )
        ? query.get("callbackURL") || query.get("callbackUrl")
        : location.pathname + location.search;
      location.replace(localPath(next));
    });
  }
  return (
    <main className="access-page">
      <header className="row spread">
        <Brand size={28} />
        <button className="plain-btn" onClick={dismissLogin}>
          <ArrowLeft size={15} />
          返回首页
        </button>
      </header>
      <form className="access-form" onSubmit={submit} key={screen}>
        <img width="54" height="54" src={"/media/" + illustration + ".png"} alt="" />
        <h1>{title}</h1>
        <p className="secondary">{description}</p>
        {["login", "register", "waitlist"].includes(screen) && (
          <SiteNotice channel={screen === "login" ? "login" : "register"} />
        )}
        {access && !!providers.length && (
          <>
            <div className="social-signins">
              {providers.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  className="btn"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      const { url } = await api<{ url: string }>("auth/social", "POST", {
                        provider,
                      });
                      location.assign(url);
                    })
                  }
                >
                  {provider === "github" ? (
                    <>
                      <Github />
                      GitHub
                    </>
                  ) : (
                    <>
                      <span className="g-badge">G</span>Google
                    </>
                  )}
                </button>
              ))}
            </div>
            <div className="access-or">或通过邮箱</div>
          </>
        )}
        {(creating || screen === "waitlist") && (
          <label className="login-entry">
            姓名
            <input
              className="field"
              name="name"
              required
              maxLength={40}
              autoComplete="name"
              placeholder="希望我们如何称呼你"
            />
          </label>
        )}
        {screen !== "reset" && (
          <label className="login-entry">
            邮箱
            <input
              className="field"
              type="email"
              autoComplete="username"
              name="email"
              placeholder="name@example.com"
              required
              maxLength={200}
              value={address}
              readOnly={!!(creating && invitation)}
              onChange={(e) => setAddress(e.target.value.trim())}
            />
          </label>
        )}
        {screen === "waitlist" && (
          <label className="login-entry">
            申请说明
            <textarea
              className="field"
              rows={3}
              name="message"
              maxLength={800}
              placeholder="简单介绍你希望如何使用 MarkAI"
            />
          </label>
        )}
        {creating && directory && (
          <div className="login-entry">
            <label htmlFor="registration-code">验证码</label>
            <div className="row">
              <input
                className="field flex-one"
                id="registration-code"
                name="code"
                minLength={6}
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                placeholder="6 位邮箱验证码"
              />
              <button
                className="btn"
                type="button"
                disabled={!!seconds || pending || !address}
                onClick={() =>
                  run(async () => {
                    await api("auth/code", "POST", { email: address, invitation });
                    setSeconds(60);
                    hint("验证码已发送，10 分钟内有效。");
                  })
                }
              >
                {seconds ? seconds + " 秒后重试" : "发送验证码"}
              </button>
            </div>
          </div>
        )}
        {(access || creating || screen === "reset") && (
          <SecretField
            label={screen === "reset" ? "新密码" : "密码"}
            name="password"
            creating={!access}
          />
        )}
        {screen === "reset" && <SecretField label="确认密码" name="confirm" creating />}
        {access && directory?.mail && (
          <button className="link forgot-link" type="button" onClick={() => change("forgot")}>
            忘记密码？
          </button>
        )}
        {feedback && (
          <div className="danger" role="alert">
            {feedback}
          </div>
        )}
        {notice && (
          <div role="status" className="caption">
            {notice}
          </div>
        )}
        <button type="submit" disabled={pending} className="btn primary">
          {pending ? "请稍候…" : action}
          <ArrowRight size={16} />
        </button>
        {!access ? (
          <p className="row">
            <button type="button" className="link" onClick={() => change("login")}>
              返回登录
            </button>
          </p>
        ) : registration || directory?.mode === "waitlist" ? (
          <p className="row">
            还没有账户？
            <button
              type="button"
              className="link"
              disabled={pending}
              onClick={() => change(registration ? "register" : "waitlist")}
            >
              {registration ? "注册" : "申请加入"}
            </button>
          </p>
        ) : (
          <p className="caption">仅限已有账户登录，如需访问请联系站点管理员</p>
        )}
      </form>
    </main>
  );
}
