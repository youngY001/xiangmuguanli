import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import prisma from '../config/database';
import nodemailer from 'nodemailer';

const router = Router();
router.use(authenticate);

type SmtpSettings = {
  host: string;
  port: string;
  secure: string;
  user: string;
  pass: string;
  from: string;
};

async function loadSmtpConfig(): Promise<SmtpSettings> {
  const keys = ['smtp.host', 'smtp.port', 'smtp.secure', 'smtp.user', 'smtp.pass', 'smtp.from'];
  const rows = await prisma.systemSettings.findMany({ where: { key: { in: keys } } });
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return {
    host: map['smtp.host'] || process.env.SMTP_HOST || '',
    port: map['smtp.port'] || process.env.SMTP_PORT || '587',
    secure: map['smtp.secure'] || process.env.SMTP_SECURE || 'false',
    user: map['smtp.user'] || process.env.SMTP_USER || '',
    pass: map['smtp.pass'] || process.env.SMTP_PASS || '',
    from: map['smtp.from'] || process.env.SMTP_FROM || '',
  };
}

// GET /api/admin/smtp-config - 获取SMTP配置
router.get('/admin/smtp-config', requireRole('admin'), async (_req: Request, res: Response) => {
  const cfg = await loadSmtpConfig();
  res.json({
    success: true,
    data: {
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure === 'true',
      user: cfg.user,
      pass: cfg.pass ? '***已配置***' : '',
      from: cfg.from,
      configured: !!(cfg.host && cfg.user && cfg.pass),
    },
  });
});

// PUT /api/admin/smtp-config - 更新SMTP配置
router.put('/admin/smtp-config', requireRole('admin'), async (req: Request, res: Response) => {
  const { host, port, secure, user, pass, from } = req.body;

  const ops: Promise<unknown>[] = [];
  const upsert = (key: string, value: string) => {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key },
        create: { key, value, category: 'smtp' },
        update: { value },
      }),
    );
  };

  if (host) upsert('smtp.host', host);
  if (port) upsert('smtp.port', String(port));
  if (secure !== undefined) upsert('smtp.secure', String(secure));
  if (user) upsert('smtp.user', user);
  if (pass) upsert('smtp.pass', pass);
  if (from) upsert('smtp.from', from);

  await Promise.all(ops);

  // 同步环境变量
  if (host) process.env.SMTP_HOST = host;
  if (port) process.env.SMTP_PORT = String(port);
  if (secure !== undefined) process.env.SMTP_SECURE = String(secure);
  if (user) process.env.SMTP_USER = user;
  if (pass) process.env.SMTP_PASS = pass;
  if (from) process.env.SMTP_FROM = from;

  res.json({ success: true, data: { message: 'SMTP 配置已保存，立即生效' } });
});

// POST /api/admin/smtp-config/test - 测试SMTP连接
router.post('/admin/smtp-config/test', requireRole('admin'), async (req: Request, res: Response) => {
  const cfg = await loadSmtpConfig();
  const testEmail = req.body.to || req.body.testEmail;

  if (!cfg.host || !cfg.user || !cfg.pass) {
    res.status(400).json({ success: false, error: { message: 'SMTP 配置不完整' } });
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: parseInt(cfg.port),
      secure: cfg.secure === 'true',
      auth: { user: cfg.user, pass: cfg.pass },
    });

    if (testEmail) {
      await transporter.sendMail({
        from: cfg.from || cfg.user,
        to: testEmail,
        subject: '项目管理系统 - SMTP 测试邮件',
        text: '这是一封测试邮件，如果您收到此邮件，说明 SMTP 配置正确。',
      });
      res.json({ success: true, data: { message: `测试邮件已发送至 ${testEmail}` } });
    } else {
      await transporter.verify();
      res.json({ success: true, data: { message: 'SMTP 连接测试成功' } });
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : '连接测试失败';
    res.status(400).json({ success: false, error: { message: msg } });
  }
});

export default router;