import { createTransport } from "nodemailer";
import { ensure, RequestError } from "../errors";
import type { AccountConfig } from "./config";

export type Mailer = (to: string, subject: string, text: string) => Promise<void>;
export const mailerFor =
  (site: AccountConfig): Mailer =>
  async (to, subject, text) => {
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
      await sender.sendMail({ from: smtp.from, to, subject: "MarkAI · " + subject, text });
    } catch {
      throw new RequestError(503, "邮件发送失败，请稍后重试或联系管理员检查邮件配置");
    } finally {
      sender.close();
    }
  };
