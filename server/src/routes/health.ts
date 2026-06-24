import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import os from 'os';
import logger from '../config/logger';
import cacheService from '../services/cacheService';

const router = Router();

/**
 * GET /api/health - 系统健康检查
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const cpuLoad = os.loadavg();

    // 检查数据库连接
    let dbStatus = 'healthy';
    let dbLatency = 0;
    try {
      const start = Date.now();
      await prisma.$queryRawUnsafe('SELECT 1');
      dbLatency = Date.now() - start;
    } catch {
      dbStatus = 'unhealthy';
    }

    // 检查 Redis 连接
    const redisAvailable = cacheService.available();
    let redisLatency = 0;
    if (redisAvailable) {
      try {
        const start = Date.now();
        await cacheService.get('__health_check__');
        redisLatency = Date.now() - start;
      } catch {
        // Redis 不可用，使用无缓存模式
      }
    }

    const health = {
      status: dbStatus === 'healthy' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(uptime),
      uptimeFormatted: `${Math.floor(uptime / 86400)}d ${Math.floor((uptime % 86400) / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`,
      version: process.env.npm_package_version || '1.0.0',
      nodeVersion: process.version,
      platform: process.platform,
      memory: {
        heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
        heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024),
        rss: Math.round(memoryUsage.rss / 1024 / 1024),
        unit: 'MB',
      },
      cpu: {
        loadAvg: cpuLoad,
        cores: os.cpus().length,
      },
      database: {
        status: dbStatus,
        latency: `${dbLatency}ms`,
      },
      redis: {
        available: redisAvailable,
        latency: redisAvailable ? `${redisLatency}ms` : 'N/A',
      },
    };

    res.json({ success: true, data: health });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '健康检查失败' } });
  }
});

export default router;