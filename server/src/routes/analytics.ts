import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

// ============ 内存缓存 ============
const CACHE_TTL = 5 * 60 * 1000; // 5分钟
const analyticsCache = new Map<string, { data: unknown; expireAt: number }>();

function getCache(key: string): unknown | null {
  const entry = analyticsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expireAt) {
    analyticsCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key: string, data: unknown): void {
  analyticsCache.set(key, { data, expireAt: Date.now() + CACHE_TTL });
}

function clearProjectCache(projectId: string): void {
  for (const key of analyticsCache.keys()) {
    if (key.includes(`:${projectId}:`)) {
      analyticsCache.delete(key);
    }
  }
}

// GET /api/analytics/throughput - 团队吞吐量分析
router.get('/analytics/throughput', async (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string;
    const days = parseInt((req.query.days as string) || '30', 10);

    const cacheKey = `analytics:${projectId}:throughput:${days}`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const where: Record<string, unknown> = { deletedAt: null, status: 'done' };
    if (projectId) {where.projectId = projectId;}

    // 最近N天每天完成的任务数
    const tasks = await prisma.task.findMany({
      where: {
        ...where,
        updatedAt: { gte: new Date(Date.now() - days * 86400000) },
      } as any,
      select: { updatedAt: true, priority: true },
      orderBy: { updatedAt: 'asc' },
    });

    // 按天聚合
    const dailyMap: Record<string, number> = {};
    for (let i = 0; i < days; i++) {
      const date = new Date(Date.now() - (days - 1 - i) * 86400000);
      dailyMap[date.toISOString().split('T')[0]] = 0;
    }
    for (const t of tasks) {
      const date = t.updatedAt.toISOString().split('T')[0];
      if (dailyMap[date] !== undefined) {dailyMap[date]++;}
    }

    const dailyThroughput = Object.entries(dailyMap).map(([date, count]) => ({
      date,
      count,
    }));

    const totalCompleted = tasks.length;
    const avgPerDay = totalCompleted / days;

    // 按周聚合
    const weeklyMap: Record<string, number> = {};
    for (const t of tasks) {
      const d = t.updatedAt;
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const key = weekStart.toISOString().split('T')[0];
      weeklyMap[key] = (weeklyMap[key] || 0) + 1;
    }
    const weeklyThroughput = Object.entries(weeklyMap).map(([weekStart, count]) => ({
      weekStart,
      count,
    }));

    const result = { dailyThroughput, weeklyThroughput, totalCompleted, avgPerDay: Math.round(avgPerDay * 10) / 10 };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取吞吐量数据失败' } });
  }
});

// GET /api/analytics/lead-time - 交付周期分析
router.get('/analytics/lead-time', async (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string;
    const days = parseInt((req.query.days as string) || '60', 10);

    const cacheKey = `analytics:${projectId}:lead-time:${days}`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const where: Record<string, unknown> = { deletedAt: null, status: 'done' };
    if (projectId) {where.projectId = projectId;}

    const tasks = await prisma.task.findMany({
      where: {
        ...where,
        updatedAt: { gte: new Date(Date.now() - days * 86400000) },
      } as any,
      select: { createdAt: true, updatedAt: true, priority: true },
      orderBy: { updatedAt: 'asc' },
    });

    const leadTimes = tasks.map((t) => {
      const lead = Math.round((t.updatedAt.getTime() - t.createdAt.getTime()) / 86400000 * 10) / 10;
      return { date: t.updatedAt.toISOString().split('T')[0], leadDays: lead, priority: t.priority };
    });

    const avgLeadTime = leadTimes.length > 0
      ? Math.round(leadTimes.reduce((s, l) => s + l.leadDays, 0) / leadTimes.length * 10) / 10
      : 0;

    // 按优先级分组
    const byPriority: Record<string, { total: number; count: number }> = {};
    for (const lt of leadTimes) {
      if (!byPriority[lt.priority]) {byPriority[lt.priority] = { total: 0, count: 0 };}
      byPriority[lt.priority].total += lt.leadDays;
      byPriority[lt.priority].count++;
    }
    const priorityAverages = Object.entries(byPriority).map(([priority, { total, count }]) => ({
      priority,
      avgDays: Math.round(total / count * 10) / 10,
    }));

    const result = { leadTimes, avgLeadTime, priorityAverages, totalAnalyzed: tasks.length };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取交付周期数据失败' } });
  }
});

// GET /api/analytics/bottleneck - 瓶颈分析
router.get('/analytics/bottleneck', async (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string;

    const cacheKey = `analytics:${projectId}:bottleneck`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const where: Record<string, unknown> = { deletedAt: null };
    if (projectId) {where.projectId = projectId;}

    // 各状态未完成任务分布
    const byStatus = await prisma.task.groupBy({
      by: ['status'],
      where: { ...where, status: { not: 'done' } } as any,
      _count: { id: true },
    });

    // 停滞天数超过阈值（7天未更新）的未完成任务
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);
    const stuck = await prisma.task.findMany({
      where: {
        ...where,
        status: { not: 'done' },
        updatedAt: { lt: sevenDaysAgo },
      } as any,
      select: { id: true, title: true, status: true, updatedAt: true, priority: true },
      take: 20,
      orderBy: { updatedAt: 'asc' },
    });

    // 各优先级排队数
    const byPriority = await prisma.task.groupBy({
      by: ['priority'],
      where: { ...where, status: { not: 'done' } } as any,
      _count: { id: true },
    });

    const result = {
      byStatus: byStatus.map((s) => ({ status: s.status, count: s._count.id })),
      byPriority: byPriority.map((p) => ({ priority: p.priority, count: p._count.id })),
      stuckTasks: stuck.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        staledDays: Math.round((Date.now() - t.updatedAt.getTime()) / 86400000),
        priority: t.priority,
      })),
    };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取瓶颈数据失败' } });
  }
});

// GET /api/analytics/summary - 综合摘要（吞吐量+周期+瓶颈合并）
router.get('/analytics/summary', async (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string;

    const cacheKey = `analytics:${projectId}:summary`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const where: Record<string, unknown> = { deletedAt: null };
    if (projectId) {where.projectId = projectId;}

    const now = Date.now();
    const thirtyDaysAgo = new Date(now - 30 * 86400000);

    const [totalCreated, totalDone, totalInProgress, doneTasks] = await Promise.all([
      prisma.task.count({ where: where as any }),
      prisma.task.count({ where: { ...where, status: 'done' } as any }),
      prisma.task.count({ where: { ...where, status: 'in_progress' } as any }),
      prisma.task.findMany({
        where: { ...where, status: 'done', updatedAt: { gte: thirtyDaysAgo } } as any,
        select: { createdAt: true, updatedAt: true },
      }),
    ]);

    const leadTimes = doneTasks.map((t) =>
      Math.round((t.updatedAt.getTime() - t.createdAt.getTime()) / 86400000 * 10) / 10
    );
    const avgLeadTime = leadTimes.length > 0
      ? Math.round(leadTimes.reduce((s, l) => s + l, 0) / leadTimes.length * 10) / 10
      : 0;

    const completionRate = totalCreated > 0 ? Math.round((totalDone / totalCreated) * 100) : 0;
    const throughput30 = doneTasks.length;

    const result = {
      totalTasks: totalCreated,
      doneTasks: totalDone,
      inProgress: totalInProgress,
      completionRate,
      throughput30,
      avgLeadTime,
      tasksRemaining: totalCreated - totalDone,
    };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取分析摘要失败' } });
  }
});

// ============ 新增：燃尽图 / 燃起图 / 累计流图 / 团队工作量 ============

// GET /api/projects/:projectId/analytics/burndown — Sprint燃尽图数据
router.get('/projects/:projectId/analytics/burndown', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const sprintId = req.query.sprintId as string;

    if (!sprintId) {
      res.status(400).json({ success: false, error: { message: 'sprintId 为必填参数' } });
      return;
    }

    const cacheKey = `analytics:${projectId}:burndown:${sprintId}`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const sprint = await prisma.sprint.findFirst({
      where: { id: sprintId, projectId, deletedAt: null },
      include: {
        tasks: {
          where: { deletedAt: null },
          select: {
            status: true,
            storyPoints: true,
            updatedAt: true,
            createdAt: true,
          },
        },
      },
    } as any) as any;

    if (!sprint) {
      res.status(404).json({ success: false, error: { message: 'Sprint 不存在' } });
      return;
    }

    // 如果Sprint没有开始日期，返回空数据
    if (!sprint.startDate || !sprint.endDate) {
      const totalPoints = sprint.tasks.reduce((s: number, t: any) => s + (t.storyPoints || 0), 0);
      const completedPoints = sprint.tasks.filter((t: any) => t.status === 'done').reduce((s: number, t: any) => s + (t.storyPoints || 0), 0);
      const result = {
        idealLine: [],
        actualLine: [],
        dates: [],
        totalPoints,
        completedPoints,
        message: 'Sprint 未设置开始/结束日期，无法生成燃尽图',
      };
      setCache(cacheKey, result);
      res.json({ success: true, data: result });
      return;
    }

    const hasStoryPoints = sprint.tasks.some((t: any) => t.storyPoints !== null && t.storyPoints > 0);
    const totalPoints = hasStoryPoints
      ? sprint.tasks.reduce((s: number, t: any) => s + (t.storyPoints || 0), 0)
      : sprint.tasks.length;
    const completedPoints = hasStoryPoints
      ? sprint.tasks.filter((t: any) => t.status === 'done').reduce((s: number, t: any) => s + (t.storyPoints || 0), 0)
      : sprint.tasks.filter((t: any) => t.status === 'done').length;

    const start = new Date(sprint.startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(sprint.endDate);
    end.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysDiff = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
    const dailyBurn = totalPoints / daysDiff;

    const dates: string[] = [];
    const idealLine: number[] = [];
    const actualLine: number[] = [];

    // 按完成日期分组已完成的故事点/任务数
    const completedByDate: Record<string, number> = {};
    for (const task of sprint.tasks) {
      if (task.status === 'done') {
        const dateStr = task.updatedAt.toISOString().split('T')[0];
        const value = hasStoryPoints ? (task.storyPoints || 0) : 1;
        completedByDate[dateStr] = (completedByDate[dateStr] || 0) + value;
      }
    }

    let cumulativeCompleted = 0;
    for (let i = 0; i <= daysDiff; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      dates.push(dateStr);
      idealLine.push(Math.round(Math.max(0, totalPoints - dailyBurn * i) * 100) / 100);

      if (currentDate <= today) {
        cumulativeCompleted += completedByDate[dateStr] || 0;
        actualLine.push(Math.round(Math.max(0, totalPoints - cumulativeCompleted) * 100) / 100);
      } else {
        // 未来日期保持当前剩余
        actualLine.push(Math.round(Math.max(0, totalPoints - cumulativeCompleted) * 100) / 100);
      }
    }

    const result = { idealLine, actualLine, dates, totalPoints, completedPoints };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取燃尽图数据失败' } });
  }
});

// GET /api/projects/:projectId/analytics/burnup — Sprint燃起图数据
router.get('/projects/:projectId/analytics/burnup', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const sprintId = req.query.sprintId as string;

    if (!sprintId) {
      res.status(400).json({ success: false, error: { message: 'sprintId 为必填参数' } });
      return;
    }

    const cacheKey = `analytics:${projectId}:burnup:${sprintId}`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const sprint = await prisma.sprint.findFirst({
      where: { id: sprintId, projectId, deletedAt: null },
      include: {
        tasks: {
          where: { deletedAt: null },
          select: {
            status: true,
            storyPoints: true,
            updatedAt: true,
            createdAt: true,
          },
        },
      },
    } as any) as any;

    if (!sprint) {
      res.status(404).json({ success: false, error: { message: 'Sprint 不存在' } });
      return;
    }

    if (!sprint.startDate || !sprint.endDate) {
      const result = {
        scopeLine: [],
        completedLine: [],
        dates: [],
        message: 'Sprint 未设置开始/结束日期，无法生成燃起图',
      };
      setCache(cacheKey, result);
      res.json({ success: true, data: result });
      return;
    }

    const hasStoryPoints = sprint.tasks.some((t: any) => t.storyPoints !== null && t.storyPoints > 0);

    const start = new Date(sprint.startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(sprint.endDate);
    end.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysDiff = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));

    // 按创建日期分组范围增长，按完成日期分组完成增长
    const scopeByDate: Record<string, number> = {};
    const completedByDate: Record<string, number> = {};
    for (const task of sprint.tasks) {
      const createdDateStr = task.createdAt.toISOString().split('T')[0];
      const value = hasStoryPoints ? (task.storyPoints || 0) : 1;
      scopeByDate[createdDateStr] = (scopeByDate[createdDateStr] || 0) + value;
      if (task.status === 'done') {
        const doneDateStr = task.updatedAt.toISOString().split('T')[0];
        completedByDate[doneDateStr] = (completedByDate[doneDateStr] || 0) + value;
      }
    }

    const dates: string[] = [];
    const scopeLine: number[] = [];
    const completedLine: number[] = [];
    let cumulativeScope = 0;
    let cumulativeCompleted = 0;

    for (let i = 0; i <= daysDiff; i++) {
      const currentDate = new Date(start);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      dates.push(dateStr);

      if (currentDate <= today) {
        cumulativeScope += scopeByDate[dateStr] || 0;
        cumulativeCompleted += completedByDate[dateStr] || 0;
      }

      scopeLine.push(cumulativeScope);
      completedLine.push(cumulativeCompleted);
    }

    const result = { scopeLine, completedLine, dates };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取燃起图数据失败' } });
  }
});

// GET /api/projects/:projectId/analytics/cfd — 累计流图数据
router.get('/projects/:projectId/analytics/cfd', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const granularity = (req.query.granularity as string) || 'day';

    if (!startDate || !endDate) {
      res.status(400).json({ success: false, error: { message: 'startDate 和 endDate 为必填参数' } });
      return;
    }

    const cacheKey = `analytics:${projectId}:cfd:${startDate}:${endDate}:${granularity}`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    // 获取项目所有任务及其状态变更记录
    const tasks = await prisma.task.findMany({
      where: {
        projectId,
        deletedAt: null,
        createdAt: { lte: end },
      } as any,
      select: {
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const statuses = ['todo', 'in_progress', 'done', 'blocked'];
    const statusLabels: Record<string, string> = {
      todo: '待办',
      in_progress: '进行中',
      done: '已完成',
      blocked: '已阻塞',
    };

    const dates: string[] = [];
    const flowData: Record<string, number[]> = {};
    for (const s of statuses) {
      flowData[s] = [];
    }

    const stepMs = granularity === 'week' ? 7 * 86400000 : 86400000;
    const current = new Date(start);

    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      dates.push(dateStr);

      // 统计截至当前日期各状态的累计任务数
      for (const s of statuses) {
        const count = tasks.filter((t) => {
          const created = t.createdAt.getTime();
          const currentMs = current.getTime();
          return created <= currentMs && t.status === s;
        }).length;
        flowData[s].push(count);
      }

      current.setTime(current.getTime() + stepMs);
    }

    const result = {
      dates,
      statuses: statuses.map((s) => ({ key: s, label: statusLabels[s] || s, data: flowData[s] })),
    };
    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取累计流图数据失败' } });
  }
});

// GET /api/projects/:projectId/analytics/team-workload — 团队工作量对比
router.get('/projects/:projectId/analytics/team-workload', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    const cacheKey = `analytics:${projectId}:team-workload`;
    const cached = getCache(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    // 获取项目成员
    const members = await prisma.memberRole.findMany({
      where: { projectId },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    } as any) as any[];

    const memberIds = members.map((m: any) => m.userId);

    // 获取每个成员分配的任务
    const assignees = await prisma.taskAssignee.findMany({
      where: {
        task: { projectId, deletedAt: null },
        userId: { in: memberIds },
      } as any,
      include: {
        task: {
          select: {
            id: true,
            status: true,
            estimatedHours: true,
            actualHours: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    } as any) as any[];

    // 按成员分组统计
    const workloadMap: Record<string, {
      assignedCount: number;
      completedCount: number;
      totalEstimatedHours: number;
      totalActualHours: number;
      leadTimes: number[];
    }> = {};

    for (const m of members) {
      workloadMap[m.userId] = {
        assignedCount: 0,
        completedCount: 0,
        totalEstimatedHours: 0,
        totalActualHours: 0,
        leadTimes: [],
      };
    }

    for (const a of assignees) {
      const wl = workloadMap[a.userId];
      if (!wl) continue;
      wl.assignedCount++;
      if (a.task?.status === 'done') {
        wl.completedCount++;
        const leadDays = Math.round(
          (a.task.updatedAt.getTime() - a.task.createdAt.getTime()) / 86400000 * 10
        ) / 10;
        wl.leadTimes.push(leadDays);
      }
      wl.totalEstimatedHours += a.task?.estimatedHours || 0;
      wl.totalActualHours += a.task?.actualHours || 0;
    }

    const result = members.map((m: any) => {
      const wl = workloadMap[m.userId];
      const avgLeadTime = wl.leadTimes.length > 0
        ? Math.round(wl.leadTimes.reduce((s, l) => s + l, 0) / wl.leadTimes.length * 10) / 10
        : 0;
      return {
        userId: m.userId,
        username: m.user?.username || '',
        avatar: m.user?.avatar || null,
        assignedCount: wl.assignedCount,
        completedCount: wl.completedCount,
        totalEstimatedHours: Math.round(wl.totalEstimatedHours * 10) / 10,
        totalActualHours: Math.round(wl.totalActualHours * 10) / 10,
        avgLeadTime,
      };
    });

    setCache(cacheKey, result);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取团队工作量数据失败' } });
  }
});

// 导出缓存清除函数供外部使用
export { clearProjectCache, analyticsCache };
export default router;
