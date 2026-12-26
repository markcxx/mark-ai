import { describe, expect, it } from "vitest";
import { createTransport } from "nodemailer";
import { brandCid, renderAccountEmail, type AccountEmail } from "./email-template";
import { accountMessage } from "./mailer";

const url = "https://site.example.test/link?key=example&lang=zh";
const templates: AccountEmail[] = [
  {
    kind: "application",
    url,
    email: "applicant@example.test",
    name: "A <B>",
    message: "<img src=x> & ' \"",
  },
  { kind: "invitation", url, hours: 48 },
  { kind: "verify", url },
  { kind: "reset", url },
  { kind: "code", code: "102938" },
];
describe("account mail", () => {
  it.each(templates)("renders $kind in plain text and accessible email HTML", (template) => {
    const result = renderAccountEmail(template);
    expect(result.html).toContain("cid:" + brandCid);
    expect(result.html).toContain('lang="zh-CN"');
    expect(result.html).not.toMatch(/<script|<img src=x>|src="https?:/);
    if (template.kind === "code") {
      expect(result.text).toContain(template.code);
      expect(result.html).toContain(template.code);
      expect(result.subject).not.toContain(template.code);
      return;
    }
    expect(result.text).toContain(url);
    expect(
      result.html.match(/href="https:\/\/site.example.test\/link\?key=example&amp;lang=zh"/g),
    ).toHaveLength(2);
    if (template.kind === "application") expect(result.html).toContain("&lt;img src=x&gt;");
    if (template.kind === "invitation") expect(result.html).toContain("48 小时");
  });
  it("embeds the MarkAI logo and both email alternatives without contacting SMTP", async () => {
    const sender = createTransport({ streamTransport: true, buffer: true });
    const result = await sender.sendMail(
      accountMessage("no-reply@example.test", "member@example.test", templates[1]),
    );
    const mime = result.message.toString("utf8");
    expect(mime).toContain("multipart/alternative");
    expect(mime).toContain("text/plain");
    expect(mime).toContain("text/html");
    expect(mime).toContain("Content-ID: <" + brandCid + ">");
    expect(mime).toContain("Content-Type: image/png");
  });
});
