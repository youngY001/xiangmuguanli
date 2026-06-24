import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// 状态对应的颜色
const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c',
  in_progress: '#1677ff',
  done: '#52c41a',
  blocked: '#ff4d4f',
  review: '#722ed1',
};

/** 解析逗号分隔的事件类型筛选参数 */
const parseEventTypes = (types?: string): Set<string> | null => {
  if (!types) { return null; }
  const set = new Set(types.split(',').map((t) => t.trim()).filter(Boolean));
  return set.size > 0 ? set : null;
};

/** 获取用户有权访问的项目ID列表 */
const getAllowedProjectIds = async (
  userId: string,
  isAdmin: boolean,
  projectId?: string,
): Promise<string[]> => {
  if (projectId) {return [projectId];}
  if (isAdmin) {
    const projects = await prisma.project.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    return projects.map((p) => p.id);
  }
  const memberships = await prisma.projectMember.findMany({
    where: { userId },
    select: { projectId: true },
  });
  return memberships.map((m) => m.projectId);
};

/** 获取项目名称映射 */
const getProjectMap = async (projectIds: string[]): Promise<Record<string, string>> => {
  const map: Record<string, string> = {};
  const projects = await prisma.project.findMany({
    where: { id: { in: projectIds }, deletedAt: null },
    select: { id: true, name: true },
  });
  for (const p of projects) {
    map[p.id] = p.name;
  }
  return map;
};

/**
 * @swagger
 * /api/calendar/events:
 *   get:
 *     summary: 获取日历事件
 *     tags: [Calendar]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *         description: 开始日期 YYYY-MM-DD
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *         description: 结束日期 YYYY-MM-DD
 *       - in: query
 *         name: projectId
 *         schema:
 *           type: string
 *         description: 项目ID筛选
 *       - in: query
 *         name: eventTypes
 *         schema:
 *           type: string
 *         description: 事件类型筛选，逗号分隔 task,milestone,sprint
 *     responses:
 *       200:
 *         description: 日历事件列表
 */
// GET /api/calendar/events - 获取日历事件
router.get('/calendar/events', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const isAdmin = req.user!.role === 'admin';
    const { startDate, endDate, projectId, eventTypes } = req.query as Record<string, string>;

    const typeFilter = parseEventTypes(eventTypes);

    const allowedProjectIds = await getAllowedProjectIds(userId, isAdmin, projectId);
    if (allowedProjectIds.length === 0) {
      res.json({ success: true, data: [] });
      return;
    }

    const projectMap = await getProjectMap(allowedProjectIds);

    const events: any[] = [];

    // ---- 任务事件 ----
    if (!typeFilter || typeFilter.has('task')) {
      const taskWhere: any = {
        projectId: { in: allowedProjectIds },
        deletedAt: null,
        startDate: { not: null },
        endDate: { not: null },
      };
      if (startDate) {
        taskWhere.endDate = { gte: new Date(startDate) };
      }
      if (endDate) {
        taskWhere.startDate = { lte: new Date(endDate) };
      }

      const tasks = await prisma.task.findMany({
        where: taskWhere,
        select: {
          id: true, title: true, startDate: true, endDate: true,
          status: true, projectId: true,
        },
        orderBy: { startDate: 'asc' },
      });

      for (const task of tasks) {
        events.push({
          id: `task-${task.id}`,
          type: 'task',
          title: task.title,
          start: task.startDate ? (task.startDate as Date).toISOString().split('T')[0] : null,
          end: task.endDate ? (task.endDate as Date).toISOString().split('T')[0] : null,
          status: task.status,
          color: STATUS_COLORS[task.status] || '#1677ff',
          projectName: projectMap[task.projectId] || '',
          projectId: task.projectId,
        });
      }
    }

    // ---- 里程碑事件 ----
    if (!typeFilter || typeFilter.has('milestone')) {
      const milestoneWhere: any = {
        projectId: { in: allowedProjectIds },
        deletedAt: null,
        dueDate: { not: null },
      };
      if (startDate) {
        milestoneWhere.dueDate = { gte: new Date(startDate) };
      }
      if (endDate) {
        milestoneWhere.dueDate = { ...(milestoneWhere.dueDate || {}), lte: new Date(endDate) };
      }

      const milestones = await prisma.milestone.findMany({
        where: milestoneWhere,
        select: {
          id: true, name: true, dueDate: true, status: true, projectId: true,
        },
        orderBy: { dueDate: 'asc' },
      });

      for (const milestone of milestones) {
        const dueDateStr = milestone.dueDate
          ? (milestone.dueDate as Date).toISOString().split('T')[0]
          : null;
        events.push({
          id: `milestone-${milestone.id}`,
          type: 'milestone',
          title: milestone.name,
          start: dueDateStr,
          end: dueDateStr,
          status: milestone.status,
          color: '#fa8c16',
          projectName: projectMap[milestone.projectId] || '',
          projectId: milestone.projectId,
        });
      }
    }

    // ---- Sprint 事件 ----
    if (!typeFilter || typeFilter.has('sprint')) {
      const sprintWhere: any = {
        projectId: { in: allowedProjectIds },
        deletedAt: null,
        startDate: { not: null },
        endDate: { not: null },
      };
      if (startDate) {
        sprintWhere.endDate = { gte: new Date(startDate) };
      }
      if (endDate) {
        sprintWhere.startDate = { lte: new Date(endDate) };
      }

      const sprints = await prisma.sprint.findMany({
        where: sprintWhere,
        select: {
          id: true, name: true, startDate: true, endDate: true,
          status: true, projectId: true,
        },
        orderBy: { startDate: 'asc' },
      });

      for (const sprint of sprints) {
        events.push({
          id: `sprint-${sprint.id}`,
          type: 'sprint',
          title: sprint.name,
          start: sprint.startDate ? (sprint.startDate as Date).toISOString().split('T')[0] : null,
          end: sprint.endDate ? (sprint.endDate as Date).toISOString().split('T')[0] : null,
          status: sprint.status,
          color: '#722ed1',
          projectName: projectMap[sprint.projectId] || '',
          projectId: sprint.projectId,
        });
      }
    }

    res.json({ success: true, data: events });
  } catch (error) {
    logger.error({ err: error }, '[Calendar] 获取事件失败:');
    res.status(500).json({ success: false, error: { message: '获取日历事件失败' } });
  }
});

/**
 * @swagger
 * /api/calendar/stats:
 *   get:
 *     summary: 获取日历统计概览
 *     tags: [Calendar]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *         description: 开始日期 YYYY-MM-DD
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *         description: 结束日期 YYYY-MM-DD
 *       - in: query
 *         name: projectId
 *         schema:
 *           type: string
 *         description: 项目ID筛选
 *     responses:
 *       200:
 *         description: 日历统计数据
 */
// GET /api/calendar/stats - 获取日历统计
router.get('/calendar/stats', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const isAdmin = req.user!.role === 'admin';
    const { startDate, endDate, projectId } = req.query as Record<string, string>;

    const allowedProjectIds = await getAllowedProjectIds(userId, isAdmin, projectId);

    if (allowedProjectIds.length === 0) {
      res.json({
        success: true,
        data: { totalEvents: 0, taskCount: 0, milestoneCount: 0, sprintCount: 0, overdueCount: 0 },
      });
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 任务统计
    const taskWhere: any = {
      projectId: { in: allowedProjectIds },
      deletedAt: null,
      startDate: { not: null },
      endDate: { not: null },
    };
    if (startDate) {taskWhere.endDate = { gte: new Date(startDate) };}
    if (endDate) {taskWhere.startDate = { lte: new Date(endDate) };}

    const taskCount = await prisma.task.count({ where: taskWhere });

    // 逾期任务数
    const overdueCount = await prisma.task.count({
      where: {
        ...taskWhere,
        endDate: { ...(taskWhere.endDate || {}), lt: today },
        status: { notIn: ['done', 'completed'] },
      },
    });

    // 里程碑统计
    const milestoneWhere: any = {
      projectId: { in: allowedProjectIds },
      deletedAt: null,
      dueDate: { not: null },
    };
    if (startDate) {milestoneWhere.dueDate = { gte: new Date(startDate) };}
    if (endDate) {
      milestoneWhere.dueDate = { ...(milestoneWhere.dueDate || {}), lte: new Date(endDate) };
    }

    const milestoneCount = await prisma.milestone.count({ where: milestoneWhere });

    // Sprint 统计
    const sprintWhere: any = {
      projectId: { in: allowedProjectIds },
      deletedAt: null,
      startDate: { not: null },
      endDate: { not: null },
    };
    if (startDate) {sprintWhere.endDate = { gte: new Date(startDate) };}
    if (endDate) {sprintWhere.startDate = { lte: new Date(endDate) };}

    const sprintCount = await prisma.sprint.count({ where: sprintWhere });

    res.json({
      success: true,
      data: {
        totalEvents: taskCount + milestoneCount + sprintCount,
        taskCount,
        milestoneCount,
        sprintCount,
        overdueCount,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '[Calendar] 获取统计失败:');
    res.status(500).json({ success: false, error: { message: '获取日历统计失败' } });
  }
});

export default router;