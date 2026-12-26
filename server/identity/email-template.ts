export type AccountEmail =
  | { kind: "code"; code: string }
  | { kind: "verify" | "reset"; url: string }
  | { kind: "invitation"; url: string; hours: number }
  | { kind: "application"; url: string; email: string; name?: string; message?: string };

type Layout = {
  title: string;
  section: string;
  intro: string;
  note: string;
  code?: string;
  fields?: [string, string][];
  button?: string;
  url?: string;
};

function content(email: AccountEmail): Layout {
  switch (email.kind) {
    case "code":
      return {
        title: "验证你的邮箱",
        section: "账号注册",
        intro: "请在注册页面输入以下验证码，完成邮箱验证。",
        code: email.code,
        note: "验证码 10 分钟内有效。请勿将验证码透露给他人。",
      };
    case "verify":
      return {
        title: "确认你的邮箱",
        section: "账号安全",
        intro: "确认这是你的邮箱，即可继续使用 MarkAI。",
        button: "验证邮箱",
        url: email.url,
        note: "请在 1 小时内完成验证。",
      };
    case "reset":
      return {
        title: "重置你的密码",
        section: "账号安全",
        intro: "我们收到了重置密码的请求。请点击下方按钮，为你的 MarkAI 账户设置新密码。",
        button: "重置密码",
        url: email.url,
        note: "链接 1 小时内有效。如非本人操作，你的密码不会改变。",
      };
    case "invitation":
      return {
        title: "你的加入申请已通过",
        section: "等候名单",
        intro: "欢迎加入 MarkAI！请使用收到这封邮件的邮箱完成验证，并设置登录密码。",
        button: "接受邀请并注册",
        url: email.url,
        note: `邀请链接 ${email.hours} 小时内有效，只能使用一次。请勿转发给他人。`,
      };
    case "application": {
      const fields: [string, string][] = [];
      if (email.name) fields.push(["姓名", email.name]);
      fields.push(["邮箱", email.email]);
      if (email.message) fields.push(["申请说明", email.message]);
      return {
        title: "新的等候名单申请",
        section: "管理通知",
        intro: "有一位用户申请加入 MarkAI，请前往管理后台审核。",
        fields,
        button: "查看注册申请",
        url: email.url,
        note: "审核通过后，申请人才能使用专属邀请链接创建账号。",
      };
    }
  }
}

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => entities[c]);
export const brandCid = "markai-brand@markai";
export function renderAccountEmail(email: AccountEmail) {
  const { title, section, intro, note, code, fields, button, url } = content(email);
  if (url && !/^https?:$/.test(new URL(url).protocol)) throw Error("邮件链接无效");
  const subject = "MarkAI — " + (code ? "邮箱验证码" : title);
  const footer = fields
    ? "这是一封管理员通知，请勿直接回复。"
    : "如果这不是你的操作，请忽略这封邮件。";
  const text = [
    title,
    intro,
    code,
    fields?.map(([label, value]) => label + "  " + value).join("\n"),
    button,
    url,
    note,
    footer,
  ]
    .filter(Boolean)
    .join("\n\n");
  const link = escape(url || "");
  // A table-based, fluid layout also works without remote fonts, CSS variables or external images.
  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${escape(subject)}</title>
<style>body,table,td{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{border-spacing:0} a{color:inherit} @media only screen and (max-width:520px){.shell{padding:16px 10px!important}.paper{padding:23px 19px!important}.heading{font-size:22px!important}.digits{font-size:29px!important;letter-spacing:6px!important}}</style>
</head><body style="margin:0;padding:0;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',Arial,sans-serif;color:#1d2025">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escape(intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f6f8"><tr><td align="center" class="shell" style="padding:36px 14px">
<!--[if mso]><table role="presentation" width="536"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:536px;border:1px solid #e5e7eb;border-radius:16px;table-layout:fixed">
<tr><td class="paper" style="padding:30px 34px 27px;word-wrap:break-word;overflow-wrap:anywhere">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td width="39"><img width="36" height="36" style="margin-left:-4px;display:block;border:0" src="cid:${brandCid}" alt=""></td>
<td style="font-size:21px;letter-spacing:-.8px;font-weight:750;color:#18191b">MarkAI</td>
<td align="right" style="font-size:12px;color:#767d88">${escape(section)}</td></tr></table>
<h1 class="heading" style="margin:27px 0 10px;font-size:24px;font-weight:650;line-height:1.4;color:#191c22">${escape(title)}</h1>
<p style="margin:0 0 22px;color:#525965;font-size:15px;line-height:1.8">${escape(intro)}</p>
${code ? `<div dir="ltr" class="digits" style="margin-bottom:18px;padding:17px 0 17px 8px;text-align:center;letter-spacing:8px;border-radius:12px;background:#f4f5f7;color:#15191e;font:700 34px/1.45 'SFMono-Regular',Consolas,monospace">${escape(code)}</div>` : ""}
${fields ? `<div style="border-radius:10px;background:#f6f7f9;padding:4px 16px 15px;margin-bottom:22px">${fields.map(([name, value]) => `<p style="font-size:12px;color:#757b86;margin:12px 0 4px">${escape(name)}</p><div dir="auto" style="font-size:14px;line-height:1.65;white-space:pre-wrap;word-break:break-word;color:#222831">${escape(value)}</div>`).join("")}</div>` : ""}
${button ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:18px"><tr><td bgcolor="#1c1e22" style="border-radius:9px"><a target="_blank" rel="noreferrer" href="${link}" style="display:inline-block;padding:12px 22px;font-weight:600;font-size:15px;line-height:20px;text-decoration:none;color:#fff">${escape(button)}</a></td></tr></table>` : ""}
<p style="margin:0;color:#626873;font-size:13px;line-height:1.8">${escape(note)}</p>
${button ? `<div style="margin-top:24px;border-top:1px solid #eceef1;padding-top:17px;color:#757b86;font-size:12px;line-height:1.8">如果按钮无法打开，请复制链接到浏览器。<div style="margin-top:5px;word-break:break-all"><a href="${link}" style="text-decoration:underline;color:#3864b5;word-break:break-all" rel="noreferrer">${link}</a></div></div>` : ""}
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
<p style="margin:16px auto 0;color:#797f87;font-size:12px;line-height:1.7;text-align:center">${escape(footer)}</p>
</td></tr></table></body></html>`;
  return { subject, html, text };
}
