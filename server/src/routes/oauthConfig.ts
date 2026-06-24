import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import prisma from '../config/database';

const router = Router();
router.use(authenticate);

// 从数据库加载配置
async function loadOAuthConfig(): Promise<Record<string, unknown>> {
  const keys = [
    'oauth.github.clientId',
    'oauth.github.clientSecret',
    'oauth.github.callbackUrl',
    'oauth.github.enabled',
    'oauth.google.clientId',
    'oauth.google.clientSecret',
    'oauth.google.callbackUrl',
    'oauth.google.enabled',
  ];
  const rows = await prisma.systemSettings.findMany({
    where: { key: { in: keys } },
  });
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

// GET /api/admin/oauth-config - 获取OAuth配置
router.get('/admin/oauth-config', requireRole('admin'), async (_req: Request, res: Response) => {
  const cfg = await loadOAuthConfig();

  res.json({
    success: true,
    data: {
      providers: [
        {
          provider: 'github',
          label: 'GitHub',
          enabled: cfg['oauth.github.enabled'] === 'true',
          configured: !!(cfg['oauth.github.clientId'] && cfg['oauth.github.clientSecret']),
          config: {
            clientId: cfg['oauth.github.clientId'] ? '***已配置***' : '',
            callbackUrl: (cfg['oauth.github.callbackUrl'] as string) || '',
          },
        },
        {
          provider: 'google',
          label: 'Google',
          enabled: cfg['oauth.google.enabled'] === 'true',
          configured: !!(cfg['oauth.google.clientId'] && cfg['oauth.google.clientSecret']),
          config: {
            clientId: cfg['oauth.google.clientId'] ? '***已配置***' : '',
            callbackUrl: (cfg['oauth.google.callbackUrl'] as string) || '',
          },
        },
      ],
    },
  });
});

// PUT /api/admin/oauth-config - 更新OAuth配置
router.put('/admin/oauth-config', requireRole('admin'), async (req: Request, res: Response) => {
  const { provider, clientId, clientSecret, callbackUrl, enabled } = req.body;

  if (!provider) {
    res.status(400).json({ success: false, error: { message: '请指定提供商' } });
    return;
  }

  const prefix = `oauth.${provider}`;
  const ops: Promise<unknown>[] = [];

  if (enabled !== undefined) {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key: `${prefix}.enabled` },
        create: { key: `${prefix}.enabled`, value: String(enabled), category: 'oauth' },
        update: { value: String(enabled) },
      }),
    );
  }
  if (clientId) {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key: `${prefix}.clientId` },
        create: { key: `${prefix}.clientId`, value: clientId, category: 'oauth' },
        update: { value: clientId },
      }),
    );
  }
  if (clientSecret) {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key: `${prefix}.clientSecret` },
        create: { key: `${prefix}.clientSecret`, value: clientSecret, category: 'oauth' },
        update: { value: clientSecret },
      }),
    );
  }
  if (callbackUrl) {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key: `${prefix}.callbackUrl` },
        create: { key: `${prefix}.callbackUrl`, value: callbackUrl, category: 'oauth' },
        update: { value: callbackUrl },
      }),
    );
  }
  await Promise.all(ops);

  // 同步环境变量
  if (clientId) process.env[`${provider.toUpperCase()}_CLIENT_ID`] = clientId;
  if (clientSecret) process.env[`${provider.toUpperCase()}_CLIENT_SECRET`] = clientSecret;
  if (callbackUrl) process.env[`${provider.toUpperCase()}_CALLBACK_URL`] = callbackUrl;

  res.json({ success: true, data: { message: '配置已保存，立即生效' } });
});

export default router;