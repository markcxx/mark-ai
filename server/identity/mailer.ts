import { createTransport } from "nodemailer";
import { ensure, RequestError } from "../errors";
import type { AccountConfig } from "./config";

import { existsSync, readFileSync } from "node:fs";
import { type AccountEmail, brandCid, renderAccountEmail } from "./email-template";

export type Mailer = (to: string, template: AccountEmail) => Promise<void>;

export function accountMessage(from: string, to: string, template: AccountEmail) {
  // The same brand asset is available in the Vite workspace and the production image.
  const icon = existsSync("public/apple-touch-icon.png")
    ? "public/apple-touch-icon.png"
    : "dist/apple-touch-icon.png";
  return {
    from,
    to,
    ...renderAccountEmail(template),
    attachments: [
      {
        filename: "markai.png",
        contentType: "image/png",
        content: readFileSync(icon),
        cid: brandCid,
        contentDisposition: "inline" as const,
      },
    ],
  };
}
export const mailerFor =
  (site: AccountConfig): Mailer =>
  async (to, template) => {
    const smtp = site.email;
    ensure(smtp, "当前站点未配置邮件，请联系管理员", 503);
    const sender = createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      requireTLS: !smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 15000,
      socketTimeout: 30000,
    });
    try {
      await sender.sendMail(accountMessage(smtp.from, to, template));
    } catch {
      throw new RequestError(503, "邮件发送失败，请稍后重试或联系管理员检查邮件配置");
    } finally {
      sender.close();
    }
  };
