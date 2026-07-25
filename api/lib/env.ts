import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

export const env = {
  /** 用作 JWT 签名密钥 */
  appSecret: required("APP_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: required("DATABASE_URL"),
  /** SMTP 邮件配置（阿里云企业邮箱） */
  smtpHost: required("SMTP_HOST"),
  smtpPort: parseInt(required("SMTP_PORT") || "465", 10),
  smtpUser: required("SMTP_USER"),
  smtpPass: required("SMTP_PASS"),
  smtpFrom: required("SMTP_FROM"),
  /** 管理员邮箱（首次注册自动赋予 admin 角色） */
  ownerEmail: process.env.OWNER_EMAIL ?? "",
};
