import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

/**
 * GET /api/audit-logs
 * 审计日志查询 API（仅 admin 可见）
 * 支持: page, limit, entityType, projectId, userId, action, search, startDate, endDate 筛选
 */
router.get('/audit-logs', async (req: Request, res: Response) => {
  try {
    const {
      page = '1',
      limit = '20',
      entityType,
      projectId,
      userId,
      action,
      search,
      startDate,
      endDate,
    } = req.query as Record<string, string>;

    const pageNum = parseInt(page);
    const pageSize = parseInt(limit);
    const skip = (pageNum - 1) * pageSize;

    const conditions: Record<string, unknown>[] = [];

    if (req.user!.role !== 'admin') {
      conditions.push({ userId: req.user!.id });
    }

    if (entityType) {
      conditions.push({ entityType });
    }
    if (projectId) {
      conditions.push({ projectId });
    }
    if (userId) {
      conditions.push({ userId });
    }
    if (action) {
      conditions.push({ action });
    }

    if (startDate || endDate) {
      const createdAt: Record<string, Date> = {};
      if (startDate) createdAt.gte = new Date(startDate);
      if (endDate) createdAt.lte = new Date(endDate);
      conditions.push({ createdAt });
    }

    // 服务端搜索：匹配实体名称、操作类型、用户名
    if (search) {
      conditions.push({
        OR: [
          { entityName: { contains: search, mode: 'insensitive' } },
          { action: { contains: search, mode: 'insensitive' } },
          { user: { username: { contains: search, mode: 'insensitive' } } },
        ],
      });
    }

    const where = conditions.length > 0 ? { AND: conditions } : {};

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, username: true, avatar: true, role: true } },
          project: { select: { id: true, name: true } },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: {
        page: pageNum,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取审计日志失败:');
    res.status(500).json({ success: false, error: { message: '获取审计日志失败' } });
  }
});

/**
 * GET /api/audit-logs/stats - 审计日志统计
 */
router.get('/audit-logs/stats', async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '仅管理员可查看审计统计' } });
      return;
    }

    const { days = '30' } = req.query as Record<string, string>;
    const since = new Date();
    since.setDate(since.getDate() - parseInt(days));

    const [totalToday, totalWeek, byAction, byEntityType] = await Promise.all([
      prisma.auditLog.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
      prisma.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } }),
      prisma.auditLog.groupBy({
        by: ['action'],
        where: { createdAt: { gte: since } },
        _count: true,
      }),
      prisma.auditLog.groupBy({
        by: ['entityType'],
        where: { createdAt: { gte: since } },
        _count: true,
        orderBy: { entityType: 'desc' },
        take: 10,
      }),
    ]);

    // 每日活跃趋势
    const dailyActivity = await prisma.$queryRawUnsafe<Array<{ date: string; count: number }>>(
      `SELECT DATE(created_at) as date, COUNT(*)::int as count
       FROM audit_logs
       WHERE created_at >= $1
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      since,
    );

    res.json({
      success: true,
      data: {
        totalToday,
        totalWeek,
        byAction: Object.fromEntries(byAction.map((a) => [a.action, typeof a._count === 'number' ? a._count : (a._count as any)._all ?? 0])),
        byEntityType: Object.fromEntries(byEntityType.map((e) => [e.entityType, typeof e._count === 'number' ? e._count : (e._count as any)._all ?? 0])),
        dailyActivity,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取审计统计失败:');
    res.status(500).json({ success: false, error: { message: '获取审计统计失败' } });
  }
});

/**
 * GET /api/audit-logs/entity-types
 * 获取所有已记录的实体类型列表（用于筛选下拉）
 */
router.get('/audit-logs/entity-types', async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '仅管理员可查看审计日志' } });
      return;
    }

    const types = await prisma.auditLog.findMany({
      select: { entityType: true },
      distinct: ['entityType'],
    });

    res.json({
      success: true,
      data: types.map((t) => t.entityType),
    });
  } catch (error) {
    logger.error({ err: error }, '获取实体类型失败:');
    res.status(500).json({ success: false, error: { message: '获取实体类型失败' } });
  }
});

export default router;