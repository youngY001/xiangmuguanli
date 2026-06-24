// 定时任务调度器：管理备份计划和集成事件推送
import * as cron from 'node-cron';
import prisma from '../config/database';
import { exportProjectData, exportSystemData } from './backupService';
import logger from '../config/logger';

let backupTask: cron.ScheduledTask | null = null;
let cleanupTask: cron.ScheduledTask | null = null;
let monitorTask: cron.ScheduledTask | null = null;

// ========== 备份调度 ==========

async function loadScheduleConfig() {
  const keys = ['backup.schedule.enabled', 'backup.schedule.cron', 'backup.schedule.retention', 'backup.schedule.type'];
  const rows = await prisma.systemSettings.findMany({ where: { key: { in: keys } } });
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return {
    enabled: map['backup.schedule.enabled'] === 'true',
    cron: map['backup.schedule.cron'] || '0 2 * * *',
    retention: parseInt(map['backup.schedule.retention'] || '7'),
    type: map['backup.schedule.type'] || 'full',
  };
}

async function executeBackup() {
  try {
    const config = await loadScheduleConfig();
    if (!config.enabled) return;

    logger.info('[CronScheduler] 开始执行定时备份...');

    if (config.type === 'full') {
      const data = await exportSystemData();
      await prisma.systemSettings.upsert({
        where: { key: 'backup.last_full_backup' },
        create: { key: 'backup.last_full_backup', value: JSON.stringify(data), category: 'backup' },
        update: { value: JSON.stringify(data) },
      });
    } else {
      // 单项目备份：备份所有活跃项目
      const projects = await prisma.project.findMany({
        where: { deletedAt: null, status: { not: 'archived' } },
        select: { id: true, name: true },
      });

      for (const project of projects) {
        const projectData = await exportProjectData(project.id);
        await prisma.systemSettings.upsert({
          where: { key: `backup.project.${project.id}` },
          create: { key: `backup.project.${project.id}`, value: JSON.stringify(projectData), category: 'backup' },
          update: { value: JSON.stringify(projectData) },
        });
      }
    }

    // 记录最后备份时间
    await prisma.systemSettings.upsert({
      where: { key: 'backup.last_backup_time' },
      create: { key: 'backup.last_backup_time', value: new Date().toISOString(), category: 'backup' },
      update: { value: new Date().toISOString() },
    });

    logger.info('[CronScheduler] 定时备份完成');
  } catch (error) {
    logger.error({ err: error }, '[CronScheduler] 定时备份失败');
  }
}

// ========== 过期备份清理 ==========

async function cleanupOldBackups() {
  try {
    const retention = parseInt(
      (await prisma.systemSettings.findUnique({ where: { key: 'backup.schedule.retention' } }))?.value || '7',
    );

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retention);

    // 标记过期备份为过期（保留最后一份）
    const backups = await prisma.systemSettings.findMany({
      where: { key: { startsWith: 'backup.project.' }, category: 'backup' },
      orderBy: { updatedAt: 'desc' },
    });

    // 按项目分组，每个项目只保留最近一份
    const seenProjects = new Set<string>();
    for (const backup of backups) {
      const projectId = backup.key.replace('backup.project.', '');
      if (seenProjects.has(projectId)) {
        await prisma.systemSettings.delete({ where: { key: backup.key } }).catch(() => {});
      } else {
        seenProjects.add(projectId);
      }
    }

    logger.info({ cleaned: backups.length - seenProjects.size }, '[CronScheduler] 清理过期备份完成');
  } catch (error) {
    logger.error({ err: error }, '[CronScheduler] 清理过期备份失败');
  }
}

// ========== 配置变更监控 ==========

let lastReloadValue = '';

async function checkConfigChanges() {
  try {
    const reload = await prisma.systemSettings.findUnique({ where: { key: 'backup.schedule.reload' } });
    const triggerNow = await prisma.systemSettings.findUnique({ where: { key: 'backup.schedule.trigger_now' } });

    // 检查是否需要重新加载调度
    if (reload && reload.value !== lastReloadValue) {
      lastReloadValue = reload.value;
      await restartScheduler();
      logger.info('[CronScheduler] 调度已重新加载');
    }

    // 检查是否需要立即执行备份
    if (triggerNow) {
      await prisma.systemSettings.delete({ where: { key: 'backup.schedule.trigger_now' } }).catch(() => {});
      logger.info('[CronScheduler] 触发立即备份');
      await executeBackup();
    }
  } catch {
    // 静默失败
  }
}

// ========== 启停调度器 ==========

async function startScheduler() {
  const config = await loadScheduleConfig();

  if (backupTask) backupTask.stop();
  if (cleanupTask) cleanupTask.stop();
  if (monitorTask) monitorTask.stop();

  if (config.enabled && cron.validate(config.cron)) {
    backupTask = cron.schedule(config.cron, executeBackup);
    logger.info({ cron: config.cron, type: config.type }, '[CronScheduler] 备份调度已启动');
  } else {
    logger.info('[CronScheduler] 备份调度未启用或 cron 表达式无效');
  }

  // 每天凌晨 3 点清理过期备份
  cleanupTask = cron.schedule('0 3 * * *', cleanupOldBackups);

  // 每 30 秒检查配置变更
  monitorTask = cron.schedule('*/30 * * * * *', checkConfigChanges);
}

async function restartScheduler() {
  if (backupTask) backupTask.stop();
  await startScheduler();
}

// ========== 初始化 ==========

export async function initScheduler(): Promise<void> {
  await startScheduler();
  logger.info('[CronScheduler] 定时任务调度器已初始化');
}

export function stopScheduler(): void {
  if (backupTask) backupTask.stop();
  if (cleanupTask) cleanupTask.stop();
  if (monitorTask) monitorTask.stop();
  backupTask = null;
  cleanupTask = null;
  monitorTask = null;
  logger.info('[CronScheduler] 调度器已停止');
}