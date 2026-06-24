import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import logger from '../config/logger';

dotenv.config();

/** 邮件服务是否可用 */
let available = false;

/** nodemailer transporter 实例 */
let transporter: nodemailer.Transporter | null = null;

// 启动时先按环境变量初始化
initTransporter();

/** 获取当前 SMTP 配置（优先 env，可通过 reload 从 DB 覆盖） */
function getSmtpConfig() {
  return {
    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@projectmanager.local',
  };
}

function initTransporter(): void {
  const cfg = getSmtpConfig();

  if (!cfg.host || !cfg.user || !cfg.pass) {
    logger.warn('[EmailService] SMTP 配置不完整，邮件服务不可用。');
    available = false;
    return;
  }

  try {
    transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: { user: cfg.user, pass: cfg.pass },
    });

    available = true;
    logger.info({ host: cfg.host, port: cfg.port }, '[EmailService] 邮件服务已初始化');
  } catch (error) {
    logger.error({ err: error }, '[EmailService] 初始化失败');
    available = false;
  }
}

/**
 * 从数据库加载 SMTP 配置并重新初始化 transporter
 * 在 server.listen 回调中调用
 */
export async function initEmailFromDb(): Promise<void> {
  try {
    const { default: prisma } = await import('../config/database');
    const keys = ['smtp.host', 'smtp.port', 'smtp.secure', 'smtp.user', 'smtp.pass', 'smtp.from'];
    const rows = await prisma.systemSettings.findMany({ where: { key: { in: keys } } });
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }

    // 只在 env 未设置时从 DB 覆盖
    if (!process.env.SMTP_HOST && map['smtp.host']) process.env.SMTP_HOST = map['smtp.host'];
    if (!process.env.SMTP_PORT && map['smtp.port']) process.env.SMTP_PORT = map['smtp.port'];
    if (!process.env.SMTP_USER && map['smtp.user']) process.env.SMTP_USER = map['smtp.user'];
    if (!process.env.SMTP_PASS && map['smtp.pass']) process.env.SMTP_PASS = map['smtp.pass'];
    if (!process.env.SMTP_FROM && map['smtp.from']) process.env.SMTP_FROM = map['smtp.from'];

    // 重新初始化 transporter
    initTransporter();

    if (rows.length > 0) {
      logger.info({ fromDb: rows.length }, '[EmailService] 已从数据库加载 SMTP 配置');
    }
  } catch (err) {
    logger.warn({ err }, '[EmailService] 从数据库加载 SMTP 配置失败，使用环境变量');
  }
}

/**
 * 发送邮件
 */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  if (!available || !transporter) {
    logger.warn({ to, subject }, '[EmailService] 邮件服务不可用，跳过发送');
    return false;
  }

  try {
    const cfg = getSmtpConfig();
    await transporter.sendMail({ from: cfg.from, to, subject, html });
    logger.info({ to, subject }, '[EmailService] 邮件发送成功');
    return true;
  } catch (error) {
    logger.error({ err: error, to, subject }, '[EmailService] 邮件发送失败');
    return false;
  }
}

/**
 * 获取用户邮箱并发送通知邮件
 */
export async function sendEmailToUser(userId: string, subject: string, html: string): Promise<boolean> {
  if (!available) return false;

  try {
    const { default: prisma } = await import('../config/database');
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    if (!user?.email) {
      logger.warn({ userId }, '[EmailService] 用户无邮箱，跳过发送');
      return false;
    }

    return await sendEmail(user.email, subject, html);
  } catch (error) {
    logger.error({ err: error, userId }, '[EmailService] 获取用户邮箱失败');
    return false;
  }
}

/**
 * 检查用户是否开启了某类邮件通知偏好
 */
export async function shouldSendEmail(userId: string, prefKey: string): Promise<boolean> {
  if (!available) return false;

  try {
    const { default: prisma } = await import('../config/database');
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { notificationPreferences: true },
    });

    const preferences = user?.notificationPreferences as Record<string, boolean> | null;
    if (!preferences) return false;

    return preferences[prefKey] === true;
  } catch {
    return false;
  }
}

/** 检查邮件服务是否可用 */
export function isEmailAvailable(): boolean {
  return available;
}