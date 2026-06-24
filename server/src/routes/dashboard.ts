import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';
import cacheService from '../services/cacheService';

const router = Router();

router.use(authenticate);

// GET /api/dashboard/overview - 全局概览
router.get('/dashboard/overview', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // 缓存检查
    const cacheKey = `dashboard:overview:${userId}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const [
      totalProjects,
      activeProjects,
      completedProjects,
      archivedProjects,
      myTasksTotal,
      myTasksDone,
      myTasksInProgress,
      myOverdueTasks,
    ] = await Promise.all([
      // 项目总数
      prisma.project.count({
        where: {
          deletedAt: null,
          members: { some: { userId } },
        },
      }),
      // 进行中项目数
      prisma.project.count({
        where: {
          deletedAt: null,
          members: { some: { userId } },
          status: 'active',
        },
      }),
      // 已完成项目数
      prisma.project.count({
        where: {
          deletedAt: null,
          members: { some: { userId } },
          status: 'completed',
        },
      }),
      // 归档项目数
      prisma.project.count({
        where: {
          deletedAt: null,
          members: { some: { userId } },
          status: 'archived',
        },
      }),
      // 我的任务总数
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
        },
      }),
      // 我的已完成任务数
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: 'done',
        },
      }),
      // 我的进行中任务数
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: 'in_progress',
        },
      }),
      // 我的延期任务数
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: { not: 'done' },
          endDate: { lt: new Date() },
        },
      }),
    ]);

    // 任务状态分布
    const statusDistribution = await prisma.task.groupBy({
      by: ['status'],
      where: { deletedAt: null, assignees: { some: { userId } } },
      _count: { id: true },
    });

    // 近 14 天完成趋势 - 单次聚合查询替代14次串行 count
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const dailyCompletionRaw = await prisma.task.groupBy({
      by: ['updatedAt'],
      where: {
        deletedAt: null,
        assignees: { some: { userId } },
        status: 'done',
        updatedAt: { gte: fourteenDaysAgo },
      },
      _count: { id: true },
    });

    // 按日期分组统计
    const completionMap: Record<string, number> = {};
    for (const item of dailyCompletionRaw) {
      const dateKey = item.updatedAt.toISOString().split('T')[0];
      completionMap[dateKey] = (completionMap[dateKey] || 0) + item._count.id;
    }

    const dailyCompletionTrend: any[] = [];
    for (let i = 13; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split('T')[0];
      dailyCompletionTrend.push({ date: dateKey, count: completionMap[dateKey] || 0 });
    }

    // 延期任务列表
    const delayedTasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        assignees: { some: { userId } },
        status: { not: 'done' },
        endDate: { lt: new Date() },
      },
      orderBy: { endDate: 'asc' },
      take: 10,
      include: { project: { select: { name: true } } },
    });

    // 即将到来的里程碑
    const milestones = await prisma.milestone.findMany({
      where: {
        deletedAt: null,
        project: { members: { some: { userId } } },
        dueDate: { gte: new Date() },
      },
      orderBy: { dueDate: 'asc' },
      take: 10,
      include: { project: { select: { name: true } } },
    });

    const result = {
      success: true,
      data: {
        myTaskCount: myTasksTotal,
        completedCount: myTasksDone,
        inProgressCount: myTasksInProgress,
        delayedCount: myOverdueTasks,
        statusDistribution: statusDistribution.map((item) => ({
          name: item.status,
          value: item._count.id,
        })),
        dailyCompletionTrend,
        delayedTasks: delayedTasks.map((t) => ({
          id: t.id,
          title: t.title,
          projectName: t.project?.name || '',
          endDate: t.endDate,
          status: t.status,
        })),
        milestones: milestones.map((m) => ({
          id: m.id,
          title: m.name,
          date: m.dueDate,
          projectName: m.project?.name || '',
          completed: m.status === 'completed',
        })),
      },
    };
    await cacheService.set(cacheKey, result, 30);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取全局概览失败' } });
  }
});

// GET /api/projects/:projectId/dashboard - 项目仪表盘
router.get('/projects/:projectId/dashboard', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const userId = req.user!.id;

    // 缓存检查
    const cacheKey = `dashboard:project:${projectId}:${userId}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    // 项目基本信息 + 成员 + 延期任务数
    const [project, taskTotal, taskDone, requirementCount, delayedTotal] = await Promise.all([
      prisma.project.findFirst({
        where: { id: projectId, deletedAt: null },
        include: {
          members: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
        },
      }),
      prisma.task.count({ where: { projectId, deletedAt: null } }),
      prisma.task.count({ where: { projectId, deletedAt: null, status: 'done' } }),
      prisma.requirement.count({ where: { projectId, deletedAt: null } }),
      prisma.task.count({
        where: {
          projectId,
          deletedAt: null,
          status: { not: 'done' },
          endDate: { lt: new Date() },
        },
      }),
    ]);

    if (!project) {
      res.status(404).json({ success: false, error: { message: '项目不存在' } });
      return;
    }

    const completionRate = taskTotal > 0 ? Math.round((taskDone / taskTotal) * 100) : 0;

    // 延期任务列表
    const overdueTasks = await prisma.task.findMany({
      where: {
        projectId,
        deletedAt: null,
        status: { not: 'done' },
        endDate: { lt: new Date() },
      },
      orderBy: { endDate: 'asc' },
      take: 10,
      include: {
        assignees: {
          include: { user: { select: { id: true, username: true, avatar: true } } },
        },
      },
    });

    // 里程碑列表
    const milestones = await prisma.milestone.findMany({
      where: { projectId, deletedAt: null },
      orderBy: { dueDate: 'asc' },
      include: {
        _count: { select: { tasks: true } },
      },
    });

    // 任务状态分布
    const taskStatusDistribution = await prisma.task.groupBy({
      by: ['status'],
      where: { projectId, deletedAt: null },
      _count: { id: true },
    });

    // 燃尽图数据（最近 14 天）- 2次聚合查询替代42次串行查询
    const now = new Date();
    const burnDownStart = new Date(now);
    burnDownStart.setDate(burnDownStart.getDate() - 13);
    burnDownStart.setHours(0, 0, 0, 0);

    // 查询1：按 createdAt 日期分组统计每天创建的任务数
    const createdRaw = await prisma.task.groupBy({
      by: ['createdAt'],
      where: {
        projectId,
        deletedAt: null,
        createdAt: { gte: burnDownStart },
      },
      _count: { id: true },
    });

    // 查询2：按 updatedAt 日期分组统计每天完成的任务数
    const doneRaw = await prisma.task.groupBy({
      by: ['updatedAt'],
      where: {
        projectId,
        deletedAt: null,
        status: 'done',
        updatedAt: { gte: burnDownStart },
      },
      _count: { id: true },
    });

    // 按日期分组
    const createdMap: Record<string, number> = {};
    for (const item of createdRaw) {
      const dateKey = item.createdAt.toISOString().split('T')[0];
      createdMap[dateKey] = (createdMap[dateKey] || 0) + item._count.id;
    }

    const doneMap: Record<string, number> = {};
    for (const item of doneRaw) {
      const dateKey = item.updatedAt.toISOString().split('T')[0];
      doneMap[dateKey] = (doneMap[dateKey] || 0) + item._count.id;
    }

    // 查询14天前已存在的任务总数（用于计算累计创建数）
    const tasksBeforePeriod = await prisma.task.count({
      where: {
        projectId,
        deletedAt: null,
        createdAt: { lt: burnDownStart },
      },
    });

    // 查询14天前已完成的任务总数（用于计算累计完成数）
    const doneBeforePeriod = await prisma.task.count({
      where: {
        projectId,
        deletedAt: null,
        status: 'done',
        updatedAt: { lt: burnDownStart },
      },
    });

    // 在内存中计算每天的燃尽数据
    const burnDownData: any[] = [];
    let cumulativeCreated = tasksBeforePeriod;
    let cumulativeDone = doneBeforePeriod;

    for (let i = 13; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateKey = date.toISOString().split('T')[0];

      cumulativeCreated += createdMap[dateKey] || 0;
      cumulativeDone += doneMap[dateKey] || 0;

      burnDownData.push({
        date: dateKey,
        total: cumulativeCreated,
        done: doneMap[dateKey] || 0,
        cumulativeDone,
        remaining: cumulativeCreated - cumulativeDone,
      });
    }

    const result = {
      success: true,
      data: {
        name: project.name,
        description: project.description,
        status: project.status,
        startDate: project.startDate,
        endDate: project.endDate,
        requirementCount,
        taskCount: taskTotal,
        completedTaskCount: taskDone,
        delayedTaskCount: delayedTotal,
        progress: completionRate,
        members: project.members.map((m) => ({
          id: m.id,
          userId: m.user.id,
          username: m.user.username,
          avatar: m.user.avatar,
          role: m.role,
        })),
        completion: {
          total: taskTotal,
          done: taskDone,
          rate: completionRate,
        },
        overdueTasks,
        milestones,
        taskStatusDistribution: taskStatusDistribution.map((item) => ({
          status: item.status,
          count: item._count.id,
        })),
        burnDownData,
      },
    };
    await cacheService.set(cacheKey, result, 30);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取项目仪表盘失败' } });
  }
});

// ============ 多项目组合视图 (Portfolio) ============

interface PortfolioProject {
  id: string;
  name: string;
  status: string;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  delayedTasks: number;
  totalRequirements: number;
  requirementsProgress: number;
  milestones: Array<{ id: string; name: string; dueDate: string | null; status: string }>;
  upcomingMilestone: { name: string; dueDate: string } | null;
  activeSprints: Array<{ id: string; name: string; status: string; progress: number }>;
  totalHours: number;
  members: Array<{ id: string; username: string; avatar: string | null; role: string }>;
  memberCount: number;
  health: 'on_track' | 'at_risk' | 'delayed';
}

// GET /api/dashboard/portfolio - 多项目组合视图
router.get('/dashboard/portfolio', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const isAdmin = userRole === 'admin';

    // 缓存检查
    const cacheKey = `dashboard:portfolio:${userId}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const now = new Date();

    // 查询所有活跃项目
    const projects = await prisma.project.findMany({
      where: {
        deletedAt: null,
        status: 'active',
        // admin 看到所有项目，普通用户看到自己参与的项目
        ...(isAdmin ? {} : { members: { some: { userId } } }),
      },
      include: {
        members: {
          include: { user: { select: { id: true, username: true, avatar: true } } },
        },
        tasks: {
          where: { deletedAt: null },
          select: { id: true, status: true, endDate: true, sprintId: true },
        },
        requirements: {
          where: { deletedAt: null },
          select: { id: true, status: true },
        },
        milestones: {
          where: { deletedAt: null },
          select: { id: true, name: true, dueDate: true, status: true },
          orderBy: { dueDate: 'asc' },
        },
        sprints: {
          where: { deletedAt: null, status: { in: ['active', 'in_progress'] } },
          select: { id: true, name: true, status: true },
          orderBy: { startDate: 'asc' },
        },
        _count: {
          select: {
            tasks: { where: { deletedAt: null } },
          },
        },
      },
    });

    // Sprint 任务数统计 - 批量查询所有 Sprint 的任务计数
    const sprintIds = projects.flatMap((p) => p.sprints.map((s) => s.id));
    const sprintTaskCountMap: Record<string, { total: number; done: number }> = {};
    if (sprintIds.length > 0) {
      const sprintTaskCounts = await prisma.task.groupBy({
        by: ['sprintId', 'status'],
        where: {
          sprintId: { in: sprintIds },
          deletedAt: null,
        },
        _count: { id: true },
      });
      for (const item of sprintTaskCounts) {
        if (!item.sprintId) {continue;}
        if (!sprintTaskCountMap[item.sprintId]) {
          sprintTaskCountMap[item.sprintId] = { total: 0, done: 0 };
        }
        sprintTaskCountMap[item.sprintId].total += item._count.id;
        if (item.status === 'done') {
          sprintTaskCountMap[item.sprintId].done += item._count.id;
        }
      }
    }

    // 构建 taskId -> projectId 映射（用于工时汇总）
    const taskProjectMap: Record<string, string> = {};
    for (const p of projects) {
      for (const t of p.tasks) {
        taskProjectMap[t.id] = p.id;
      }
    }

    // TimeEntry 工时统计 - 批量查询并汇总到项目
    const projectHoursMap: Record<string, number> = {};
    if (Object.keys(taskProjectMap).length > 0) {
      const projectHoursResult = await prisma.timeEntry.groupBy({
        by: ['taskId'],
        where: {
          taskId: { in: Object.keys(taskProjectMap) },
        },
        _sum: { hours: true },
      });
      for (const entry of projectHoursResult) {
        if (entry._sum.hours && taskProjectMap[entry.taskId]) {
          const pId = taskProjectMap[entry.taskId];
          projectHoursMap[pId] = (projectHoursMap[pId] || 0) + entry._sum.hours;
        }
      }
    }

    // 构建返回数据
    const portfolio: PortfolioProject[] = projects.map((project) => {
      const tasks = project.tasks;
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === 'done').length;
      const inProgressTasks = tasks.filter((t) => t.status === 'in_progress').length;
      const delayedTasks = tasks.filter(
        (t) => t.status !== 'done' && t.endDate && new Date(t.endDate) < now,
      ).length;

      // 健康度计算
      let health: PortfolioProject['health'] = 'on_track';
      if (totalTasks > 0) {
        const delayRatio = delayedTasks / totalTasks;
        if (delayRatio >= 0.2) {
          health = 'delayed';
        } else if (delayRatio > 0) {
          health = 'at_risk';
        }
      }

      // 需求进度
      const reqs = project.requirements;
      const completedReqs = reqs.filter(
        (r) => r.status === 'approved' || r.status === 'completed',
      ).length;
      const requirementsProgress =
        reqs.length > 0 ? Math.round((completedReqs / reqs.length) * 100) : 0;

      // 即将到来的里程碑 (最近一个未完成且 dueDate >= now)
      const upcoming = project.milestones.find(
        (m) => m.status !== 'completed' && m.dueDate && new Date(m.dueDate) >= now,
      );

      // 活跃 Sprint 进度
      const activeSprints = project.sprints.map((s) => {
        const counts = sprintTaskCountMap[s.id] || { total: 0, done: 0 };
        const progress = counts.total > 0 ? Math.round((counts.done / counts.total) * 100) : 0;
        return {
          id: s.id,
          name: s.name,
          status: s.status,
          progress,
        };
      });

      return {
        id: project.id,
        name: project.name,
        status: project.status,
        totalTasks,
        completedTasks,
        inProgressTasks,
        delayedTasks,
        totalRequirements: reqs.length,
        requirementsProgress,
        milestones: project.milestones.map((m) => ({
          id: m.id,
          name: m.name,
          dueDate: m.dueDate?.toISOString() || null,
          status: m.status,
        })),
        upcomingMilestone: upcoming
          ? { name: upcoming.name, dueDate: upcoming.dueDate?.toISOString() || '' }
          : null,
        activeSprints,
        totalHours: projectHoursMap[project.id] || 0,
        members: project.members.map((m) => ({
          id: m.id,
          userId: m.user.id,
          username: m.user.username,
          avatar: m.user.avatar,
          role: m.role,
        })),
        memberCount: project.members.length,
        health,
      };
    });

    const result = { success: true, data: portfolio };
    await cacheService.set(cacheKey, result, 60);
    res.json(result);
  } catch (error) {
    logger.error({ err: error }, '获取组合视图数据失败:');
    res.status(500).json({ success: false, error: { message: '获取组合视图数据失败' } });
  }
});

// GET /api/dashboard/activity - 最近活动流
router.get('/dashboard/activity', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const limit = parseInt(req.query.limit as string) || 20;

    // 缓存检查
    const cacheKey = `dashboard:activity:${userId}:${limit}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const audits = await prisma.auditLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityName: true,
        projectId: true,
        createdAt: true,
        changes: true,
      },
    });

    const projectIds = [...new Set(audits.map((a) => a.projectId).filter(Boolean))] as string[];
    const projects = await prisma.project.findMany({
      where: { id: { in: projectIds } },
      select: { id: true, name: true },
    });
    const projectMap = Object.fromEntries(projects.map((p) => [p.id, p.name]));

    const activities = audits.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityName: a.entityName,
      projectName: a.projectId ? projectMap[a.projectId] || '' : '',
      createdAt: a.createdAt,
      details: a.changes ? (typeof a.changes === 'string' ? JSON.parse(a.changes) : a.changes) : null,
    }));

    const result = { success: true, data: activities };
    await cacheService.set(cacheKey, result, 60);
    res.json(result);
  } catch (error) {
    logger.error({ err: error }, '获取活动流失败:');
    res.status(500).json({ success: false, error: { message: '获取活动流失败' } });
  }
});

// GET /api/projects/:projectId/activity - 项目活动流
router.get('/projects/:projectId/activity', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const limit = parseInt(req.query.limit as string) || 20;
    const actionsParam = req.query.actions as string | undefined;

    // 缓存检查
    const cacheKey = `dashboard:project-activity:${projectId}:${limit}:${actionsParam || ''}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const where: any = { projectId };
    if (actionsParam) {
      where.action = { in: actionsParam.split(',') };
    }

    const audits = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityName: true,
        userId: true,
        createdAt: true,
        changes: true,
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    const activities = audits.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityName: a.entityName,
      username: a.user?.username || '',
      userAvatar: a.user?.avatar || null,
      createdAt: a.createdAt,
      details: a.changes ? (typeof a.changes === 'string' ? JSON.parse(a.changes) : a.changes) : null,
    }));

    const result = { success: true, data: activities };
    await cacheService.set(cacheKey, result, 60);
    res.json(result);
  } catch (error) {
    logger.error({ err: error }, '获取项目活动流失败:');
    res.status(500).json({ success: false, error: { message: '获取项目活动流失败' } });
  }
});

// GET /api/dashboard/weekly-summary - 本周工作摘要
router.get('/dashboard/weekly-summary', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    // 缓存检查
    const cacheKey = `dashboard:weekly-summary:${userId}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const now = new Date();

    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay() + 1);
    weekStart.setHours(0, 0, 0, 0);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const [
      completedThisWeek,
      createdThisWeek,
      totalInProgress,
      totalDelayed,
      upcomingDeadlines,
      hoursThisWeek,
    ] = await Promise.all([
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: 'done',
          updatedAt: { gte: weekStart, lte: weekEnd },
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          createdAt: { gte: weekStart, lte: weekEnd },
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: 'in_progress',
        },
      }),
      prisma.task.count({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: { not: 'done' },
          endDate: { lt: now },
        },
      }),
      prisma.task.findMany({
        where: {
          deletedAt: null,
          assignees: { some: { userId } },
          status: { not: 'done' },
          endDate: { gte: now, lte: weekEnd },
        },
        orderBy: { endDate: 'asc' },
        take: 5,
        include: { project: { select: { name: true } } },
      }),
      prisma.timeEntry.aggregate({
        where: {
          userId,
          date: { gte: weekStart, lte: weekEnd },
        },
        _sum: { hours: true },
      }),
    ]);

    const result = {
      success: true,
      data: {
        weekStart: weekStart.toISOString(),
        weekEnd: weekEnd.toISOString(),
        completedThisWeek,
        createdThisWeek,
        totalInProgress,
        totalDelayed,
        totalHoursThisWeek: hoursThisWeek._sum.hours || 0,
        upcomingDeadlines: upcomingDeadlines.map((t) => ({
          id: t.id,
          title: t.title,
          endDate: t.endDate,
          projectName: t.project?.name || '',
          priority: t.priority,
        })),
      },
    };
    await cacheService.set(cacheKey, result, 60);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取周报摘要失败' } });
  }
});

export default router;

// ============ 缓存清除工具函数（供其他路由在 mutation 操作后调用） ============

/**
 * 清除指定用户的仪表盘概览缓存
 */
export async function invalidateOverviewCache(userId: string): Promise<void> {
  await cacheService.del(`dashboard:overview:${userId}`);
}

/**
 * 清除指定项目的仪表盘缓存（所有用户）
 */
export async function invalidateProjectDashboardCache(projectId: string): Promise<void> {
  await cacheService.delPattern(`dashboard:project:${projectId}:*`);
}

/**
 * 清除指定用户的组合视图缓存
 */
export async function invalidatePortfolioCache(userId: string): Promise<void> {
  await cacheService.del(`dashboard:portfolio:${userId}`);
}

/**
 * 清除指定用户的活动流缓存
 */
export async function invalidateActivityCache(userId: string): Promise<void> {
  await cacheService.delPattern(`dashboard:activity:${userId}:*`);
}

/**
 * 清除指定项目的活动流缓存
 */
export async function invalidateProjectActivityCache(projectId: string): Promise<void> {
  await cacheService.delPattern(`dashboard:project-activity:${projectId}:*`);
}

/**
 * 清除指定用户的周报摘要缓存
 */
export async function invalidateWeeklySummaryCache(userId: string): Promise<void> {
  await cacheService.del(`dashboard:weekly-summary:${userId}`);
}

/**
 * 清除指定用户的所有仪表盘相关缓存（任务变更后调用）
 */
export async function invalidateAllDashboardCache(userId: string): Promise<void> {
  await Promise.all([
    cacheService.del(`dashboard:overview:${userId}`),
    cacheService.del(`dashboard:portfolio:${userId}`),
    cacheService.delPattern(`dashboard:activity:${userId}:*`),
    cacheService.del(`dashboard:weekly-summary:${userId}`),
  ]);
}

/**
 * 清除项目相关的所有仪表盘缓存（项目/任务/需求变更后调用）
 */
export async function invalidateProjectRelatedCache(projectId: string): Promise<void> {
  await Promise.all([
    cacheService.delPattern(`dashboard:project:${projectId}:*`),
    cacheService.delPattern(`dashboard:project-activity:${projectId}:*`),
    // 项目变更也会影响所有成员的组合视图和概览
    cacheService.delPattern('dashboard:portfolio:*'),
    cacheService.delPattern('dashboard:overview:*'),
  ]);
}