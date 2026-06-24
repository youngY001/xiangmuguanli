import { Queue, Worker, type JobsOptions } from 'bullmq';
import getRedis from './cacheService';
import logger from '../config/logger';
import { sendEmail } from './emailService';

// 使用已有的 Redis 连接
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ============ 队列定义 ============

// 邮件队列
export const emailQueue = new Queue('email', {
  connection: { url: REDIS_URL },
  defaultJobOptions: { attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: 100 },
});

// 报告生成队列
export const reportQueue = new Queue('reports', {
  connection: { url: REDIS_URL },
  defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 10000 }, removeOnComplete: 50 },
});

// 数据导出队列
export const exportQueue = new Queue('exports', {
  connection: { url: REDIS_URL },
  defaultJobOptions: { attempts: 2, backoff: { type: 'fixed', delay: 10000 }, removeOnComplete: 30 },
});

// ============ Workers ============

// 邮件 Worker
const emailWorker = new Worker('email', async (job) => {
  const { to, subject, html } = job.data;
  await sendEmail(to, subject, html);
  logger.info('邮件已发送: %s -> %s', subject, to);
}, {
  connection: { url: REDIS_URL },
  concurrency: 3,
  limiter: { max: 10, duration: 1000 },
});

// 报告 Worker
const reportWorker = new Worker('reports', async (job) => {
  const { reportId } = job.data;
  logger.info('报告生成任务已接收: %s', reportId);
  // 实际报告生成逻辑在这里调用
}, {
  connection: { url: REDIS_URL },
  concurrency: 2,
});

// 导出 Worker
const exportWorker = new Worker('exports', async (job) => {
  const { exportType, userId, projectId } = job.data;
  logger.info('数据导出任务已接收: type=%s user=%s', exportType, userId);
  // 实际导出逻辑在这里调用
}, {
  connection: { url: REDIS_URL },
  concurrency: 2,
});

// Worker 事件监听
emailWorker.on('completed', (job) => logger.debug('邮件任务完成: %s', job.id));
emailWorker.on('failed', (job, err) => logger.error('邮件任务失败: %s - %s', job?.id, err.message));
reportWorker.on('completed', (job) => logger.debug('报告任务完成: %s', job.id));
reportWorker.on('failed', (job, err) => logger.error('报告任务失败: %s - %s', job?.id, err.message));

// ============ 便捷方法 ============

export const queueService = {
  /** 异步发送邮件 */
  async sendEmail(to: string, subject: string, html: string, opts?: JobsOptions) {
    return emailQueue.add('send', { to, subject, html }, opts);
  },

  /** 异步生成报告 */
  async generateReport(reportId: string, opts?: JobsOptions) {
    return reportQueue.add('generate', { reportId }, opts);
  },

  /** 异步导出数据 */
  async exportData(exportType: string, userId: string, projectId: string, opts?: JobsOptions) {
    return exportQueue.add('export', { exportType, userId, projectId }, opts);
  },

  /** 获取队列状态 */
  async getQueueStats() {
    const [emailWaiting, emailActive, reportWaiting, exportWaiting] = await Promise.all([
      emailQueue.getWaitingCount(),
      emailQueue.getActiveCount(),
      reportQueue.getWaitingCount(),
      exportQueue.getWaitingCount(),
    ]);
    return { email: { waiting: emailWaiting, active: emailActive }, report: { waiting: reportWaiting }, export: { waiting: exportWaiting } };
  },
};

export default queueService;