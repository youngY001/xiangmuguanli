import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import prisma from '../config/database';
import logger from '../config/logger';

const router = Router();
router.use(authenticate);

interface BackupScheduleConfig {
  enabled: string;
  cron: string;
  retention: string;
  type: string;
}

async function loadSchedule(): Promise<BackupScheduleConfig> {
  const keys = ['backup.schedule.enabled', 'backup.schedule.cron', 'backup.schedule.retention', 'backup.schedule.type'];
  const rows = await prisma.systemSettings.findMany({ where: { key: { in: keys } } });
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return {
    enabled: map['backup.schedule.enabled'] || 'false',
    cron: map['backup.schedule.cron'] || '0 2 * * *',
    retention: map['backup.schedule.retention'] || '7',
    type: map['backup.schedule.type'] || 'full',
  };
}

// GET /api/admin/backup-schedule - 获取备份计划
router.get('/admin/backup-schedule', requireRole('admin'), async (_req: Request, res: Response) => {
  const cfg = await loadSchedule();
  res.json({
    success: true,
    data: {
      enabled: cfg.enabled === 'true',
      cron: cfg.cron,
      retention: parseInt(cfg.retention),
      type: cfg.type,
    },
  });
});

// PUT /api/admin/backup-schedule - 更新备份计划
router.put('/admin/backup-schedule', requireRole('admin'), async (req: Request, res: Response) => {
  const { enabled, cron, retention, type } = req.body;

  const ops: Promise<unknown>[] = [];
  const upsert = (key: string, value: string) => {
    ops.push(
      prisma.systemSettings.upsert({
        where: { key },
        create: { key, value, category: 'backup' },
        update: { value },
      }),
    );
  };

  if (enabled !== undefined) upsert('backup.schedule.enabled', String(enabled));
  if (cron) upsert('backup.schedule.cron', cron);
  if (retention !== undefined) upsert('backup.schedule.retention', String(retention));
  if (type) upsert('backup.schedule.type', type);

  await Promise.all(ops);

  // 触发 cron 调度器重新加载（通过设置标记）
  try {
    await prisma.systemSettings.upsert({
      where: { key: 'backup.schedule.reload' },
      create: { key: 'backup.schedule.reload', value: String(Date.now()), category: 'backup' },
      update: { value: String(Date.now()) },
    });
  } catch {
    // ignore
  }

  res.json({ success: true, data: { message: '备份计划已保存' } });
});

// POST /api/admin/backup-schedule/run-now - 立即执行备份
router.post('/admin/backup-schedule/run-now', requireRole('admin'), async (_req: Request, res: Response) => {
  try {
    const { exportSystemData } = await import('../services/backupService');
    const fs = await import('fs');
    const path = await import('path');

    const backupDir = path.resolve(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup-${timestamp}.json`;
    const filePath = path.join(backupDir, filename);

    const data = await exportSystemData();
    await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');

    await prisma.systemSettings.upsert({
      where: { key: 'backup.schedule.last_run' },
      update: { value: new Date().toISOString() },
      create: { key: 'backup.schedule.last_run', value: new Date().toISOString(), category: 'backup' },
    });

    logger.info({ filePath, size: JSON.stringify(data).length }, '[Backup] 备份已执行');

    res.json({
      success: true,
      data: {
        message: '备份已执行',
        filename,
        size: JSON.stringify(data).length,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    logger.error({ err: error }, '[Backup] 备份执行失败');
    res.status(500).json({ success: false, error: { message: '备份执行失败: ' + error.message } });
  }
});

// GET /api/admin/backup-schedule/history - 获取备份历史
router.get('/admin/backup-schedule/history', requireRole('admin'), async (_req: Request, res: Response) => {
  try {
    const fs = await import('fs');
    const path = await import('path');

    const backupDir = path.resolve(process.cwd(), 'backups');
    if (!fs.existsSync(backupDir)) {
      res.json({ success: true, data: [] });
      return;
    }

    const files = await fs.promises.readdir(backupDir);
    const backups = await Promise.all(
      files
        .filter(f => f.startsWith('backup-') && f.endsWith('.json'))
        .sort()
        .reverse()
        .slice(0, 20)
        .map(async f => {
          const stat = await fs.promises.stat(path.join(backupDir, f));
          return {
            filename: f,
            size: stat.size,
            createdAt: stat.birthtime.toISOString(),
          };
        })
    );

    res.json({ success: true, data: backups });
  } catch (error: any) {
    logger.error({ err: error }, '[Backup] 获取备份历史失败');
    res.status(500).json({ success: false, error: { message: '获取备份历史失败' } });
  }
});

export default router;