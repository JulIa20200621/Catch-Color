import nodemailer from "nodemailer";
import { env } from "./env";

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: { user: env.smtpUser, pass: env.smtpPass },
    });
  }
  return transporter;
}

/** 发送 6 位验证码邮件 */
export async function sendVerificationCode(
  email: string,
  code: string,
): Promise<void> {
  const t = getTransporter();
  await t.sendMail({
    from: env.smtpFrom,
    to: email,
    subject: "Color Catch 验证码",
    html: `
      <div style="font-family:system-ui;max-width:400px;margin:0 auto;padding:24px;">
        <h2 style="color:#3b3b3e;">Color Catch</h2>
        <p style="color:#666;font-size:14px;">你的验证码是：</p>
        <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#3b3b3e;padding:12px 0;">
          ${code}
        </div>
        <p style="color:#999;font-size:12px;">验证码 10 分钟内有效，请勿泄露给他人。</p>
      </div>
    `,
  });
}
