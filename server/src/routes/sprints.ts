import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit } from '../services/auditService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// ============ Sprint 列表相关 ============

// GET /api/projects/:projectId/sprints - 获取项目 Sprint 列表（含任务计数、进度统计）
router.get('/projects/:projectId/sprints', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;

    const sprints = await prisma.sprint.findMany({
      where: { projectId, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { tasks: true } },
        tasks: {
          where: { deletedAt: null },
          select: { status: true, progress: true },
        },
      },
    });

    const data = sprints.map((sprint) => {
      const totalTasks = sprint._count.tasks;
      const doneTasks = sprint.tasks.filter((t) => t.status === 'done').length;
      const inProgressTasks = sprint.tasks.filter((t) => t.status === 'in_progress').length;
      const avgProgress =
        totalTasks > 0
          ? Math.round(
              sprint.tasks.reduce((sum, t) => sum + (t.progress || 0), 0) / totalTasks,
            )
          : 0;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { tasks: _tasks, _count, ...rest } = sprint;
      return {
        ...rest,
        totalTasks,
        doneTasks,
        inProgressTasks,
        avgProgress,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    logger.error({ err: error }, '获取 Sprint 列表失败:');
    res.status(500).json({ success: false, error: { message: '获取 Sprint 列表失败' } });
  }
});

// POST /api/projects/:projectId/sprints - 创建 Sprint
router.post(
  '/projects/:projectId/sprints',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const projectId = req.params.projectId as string;
      const { name, goal, startDate, endDate, sortOrder } = req.body;

      if (!name) {
        res.status(400).json({ success: false, error: { message: 'Sprint 名称为必填项' } });
        return;
      }

      // 校验日期
      if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
        res.status(400).json({ success: false, error: { message: '开始日期不能晚于结束日期' } });
        return;
      }

      const sprint = await prisma.sprint.create({
        data: {
          projectId,
          name,
          goal: goal || null,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          sortOrder: sortOrder ?? 0,
        },
        include: {
          _count: { select: { tasks: true } },
        },
      });

      res.status(201).json({ success: true, data: sprint });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'CREATE',
        entityType: 'sprint',
        entityId: sprint.id,
        entityName: name,
        projectId,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '创建 Sprint 失败:');
      res.status(500).json({ success: false, error: { message: '创建 Sprint 失败' } });
    }
  },
);

// ============ Sprint 详情相关 ============

// GET /api/sprints/:id - 获取 Sprint 详情（含任务列表、燃尽图数据）
router.get('/sprints/:id', async (req: Request, res: Response) => {
  try {
    const sprint = await prisma.sprint.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        project: { select: { id: true, name: true } },
        tasks: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            assignees: {
              include: { user: { select: { id: true, username: true, avatar: true } } },
            },
            requirement: { select: { id: true, title: true } },
          },
        },
        _count: { select: { tasks: true } },
      },
    });

    if (!sprint) {
      res.status(404).json({ success: false, error: { message: 'Sprint 不存在' } });
      return;
    }

    // 计算燃尽图数据
    const totalTasks = sprint._count.tasks;
    const doneTasks = sprint.tasks.filter((t) => t.status === 'done').length;
    const inProgressTasks = sprint.tasks.filter((t) => t.status === 'in_progress').length;
    const todoTasks = sprint.tasks.filter((t) => t.status === 'todo').length;

    // 计算故事点
    const totalStoryPoints = sprint.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedStoryPoints = sprint.tasks
      .filter((t) => t.status === 'done')
      .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    // 判断是用故事点还是任务数
    const hasStoryPoints = sprint.tasks.some((t) => t.storyPoints !== null && t.storyPoints > 0);
    const totalUnit = hasStoryPoints ? totalStoryPoints : totalTasks;

    // 生成燃尽图数据
    const burndownData: Array<{
      date: string;
      remaining: number;
      ideal: number;
    }> = [];

    if (sprint.startDate && sprint.endDate && totalUnit > 0) {
      const start = new Date(sprint.startDate);
      const end = new Date(sprint.endDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const daysDiff = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
      const dailyBurn = totalUnit / daysDiff;

      // 计算每个日期实际剩余：当天结束时 status != done 的任务的故事点/任务数总和
      // 由于无法精确追溯历史状态，采用以下策略：
      // - 今天及之前：基于当前数据线性估算
      // - 今天之后：保持当前剩余不变
      const currentDate = new Date(start);
      for (let i = 0; i <= daysDiff; i++) {
        const dateStr = currentDate.toISOString().split('T')[0];

        // 理想剩余：线性递减
        const ideal = i === 0 ? totalUnit : Math.max(0, totalUnit - dailyBurn * i);

        let remaining: number;
        if (currentDate <= today) {
          // 过去日期：线性估算
          const elapsedRatio = daysDiff > 0 ? i / daysDiff : 1;
          if (hasStoryPoints) {
            const estimatedDone = completedStoryPoints * elapsedRatio;
            remaining = Math.max(0, totalStoryPoints - estimatedDone);
          } else {
            const estimatedDone = doneTasks * elapsedRatio;
            remaining = Math.max(0, totalTasks - estimatedDone);
          }
        } else {
          // 未来日期：保持当前剩余
          remaining = hasStoryPoints
            ? totalStoryPoints - completedStoryPoints
            : totalTasks - doneTasks;
        }

        burndownData.push({
          date: dateStr,
          remaining: Math.round(remaining * 100) / 100,
          ideal: Math.round(ideal * 100) / 100,
        });

        currentDate.setDate(currentDate.getDate() + 1);
      }
    }

    const completionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

    res.json({
      success: true,
      data: {
        ...sprint,
        totalTasks,
        doneTasks,
        inProgressTasks,
        todoTasks,
        completionRate,
        totalStoryPoints,
        completedStoryPoints,
        hasStoryPoints,
        burndownData,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取 Sprint 详情失败:');
    res.status(500).json({ success: false, error: { message: '获取 Sprint 详情失败' } });
  }
});

// PUT /api/sprints/:id - 更新 Sprint
router.put(
  '/sprints/:id',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { name, goal, startDate, endDate, status, sortOrder } = req.body;

      // 获取现有Sprint用于校验
      const existing = await prisma.sprint.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
      });

      if (!existing) {
        res.status(404).json({ success: false, error: { message: 'Sprint 不存在' } });
        return;
      }

      // 校验状态流转
      if (status) {
        const validTransition =
          (existing.status === 'planning' && (status === 'active' || status === 'completed')) ||
          (existing.status === 'active' && status === 'completed') ||
          existing.status === status;

        if (!validTransition) {
          res.status(400).json({
            success: false,
            error: {
              message: `无效的状态流转: ${existing.status} → ${status}。允许的流转: planning→active, planning→completed, active→completed`,
            },
          });
          return;
        }
      }

      // 校验日期
      const finalStartDate = startDate !== undefined
        ? (startDate ? new Date(startDate) : null)
        : existing.startDate;
      const finalEndDate = endDate !== undefined
        ? (endDate ? new Date(endDate) : null)
        : existing.endDate;
      if (finalStartDate && finalEndDate && finalStartDate > finalEndDate) {
        res.status(400).json({ success: false, error: { message: '开始日期不能晚于结束日期' } });
        return;
      }

      const data: Record<string, unknown> = {};
      if (name !== undefined) { data.name = name; }
      if (goal !== undefined) { data.goal = goal; }
      if (startDate !== undefined) { data.startDate = startDate ? new Date(startDate) : null; }
      if (endDate !== undefined) { data.endDate = endDate ? new Date(endDate) : null; }
      if (status !== undefined) { data.status = status; }
      if (sortOrder !== undefined) { data.sortOrder = sortOrder; }

      const sprint = await prisma.sprint.update({
        where: { id: req.params.id as string },
        data,
        include: {
          _count: { select: { tasks: true } },
        },
      });

      res.json({ success: true, data: sprint });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'UPDATE',
        entityType: 'sprint',
        entityId: req.params.id as string,
        entityName: sprint.name,
        projectId: sprint.projectId,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '更新 Sprint 失败:');
      res.status(500).json({ success: false, error: { message: '更新 Sprint 失败' } });
    }
  },
);

// DELETE /api/sprints/:id - 删除 Sprint（软删除）
router.delete(
  '/sprints/:id',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const existing = await prisma.sprint.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
        select: { name: true, projectId: true },
      });
      await prisma.sprint.update({
        where: { id: req.params.id as string },
        data: { deletedAt: new Date() },
      });
      res.json({ success: true, data: null });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'DELETE',
        entityType: 'sprint',
        entityId: req.params.id as string,
        entityName: existing?.name,
        projectId: existing?.projectId,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '删除 Sprint 失败:');
      res.status(500).json({ success: false, error: { message: '删除 Sprint 失败' } });
    }
  },
);

// ============ Sprint 任务管理 ============

// POST /api/sprints/:id/tasks - 批量添加任务到 Sprint
router.post(
  '/sprints/:id/tasks',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { taskIds } = req.body;

      if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
        res.status(400).json({ success: false, error: { message: 'taskIds 必须为非空数组' } });
        return;
      }

      await prisma.task.updateMany({
        where: {
          id: { in: taskIds },
          deletedAt: null,
        },
        data: { sprintId: req.params.id as string },
      });

      const updatedTasks = await prisma.task.findMany({
        where: { id: { in: taskIds } },
        select: { id: true, title: true },
      });

      res.json({ success: true, data: { addedCount: updatedTasks.length, tasks: updatedTasks } });
    } catch (error) {
      logger.error({ err: error }, '批量添加任务到 Sprint 失败:');
      res.status(500).json({ success: false, error: { message: '批量添加任务到 Sprint 失败' } });
    }
  },
);

// DELETE /api/sprints/:id/tasks/:taskId - 从 Sprint 移除任务
router.delete(
  '/sprints/:id/tasks/:taskId',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const task = await prisma.task.findFirst({
        where: { id: req.params.taskId as string, sprintId: req.params.id as string, deletedAt: null },
      });

      if (!task) {
        res.status(404).json({ success: false, error: { message: '该任务不在此 Sprint 中' } });
        return;
      }

      await prisma.task.update({
        where: { id: req.params.taskId as string },
        data: { sprintId: null },
      });

      res.json({ success: true, data: null });
    } catch (error) {
      logger.error({ err: error }, '从 Sprint 移除任务失败:');
      res.status(500).json({ success: false, error: { message: '从 Sprint 移除任务失败' } });
    }
  },
);

// ============ 速度追踪 (Velocity Tracking) ============

// GET /api/projects/:projectId/velocity - 获取项目速度数据
router.get('/projects/:projectId/velocity', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;

    // 获取最近完成的 Sprint（最多6个）
    const completedSprints = await prisma.sprint.findMany({
      where: { projectId, status: 'completed', deletedAt: null },
      orderBy: { endDate: 'desc' },
      take: 6,
      include: {
        tasks: {
          where: { deletedAt: null },
          select: { status: true, storyPoints: true },
        },
      },
    });

    // 计算每个 Sprint 的故事点
    const sprints = completedSprints.map((s) => {
      const totalTasks = s.tasks.length;
      const completedTasks = s.tasks.filter((t) => t.status === 'done').length;
      const totalStoryPoints = s.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const completedStoryPoints = s.tasks
        .filter((t) => t.status === 'done')
        .reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      return {
        id: s.id,
        name: s.name,
        totalStoryPoints,
        completedStoryPoints,
        totalTasks,
        completedTasks,
        startDate: s.startDate?.toISOString() || '',
        endDate: s.endDate?.toISOString() || '',
      };
    });

    // 判断是否所有 Sprint 都没有 storyPoints，用任务数 fallback
    const hasAnyStoryPoints = sprints.some(
      (s) => s.totalStoryPoints > 0,
    );

    const velocitySprints = sprints.map((s) => ({
      ...s,
      velocityUnit: hasAnyStoryPoints ? s.completedStoryPoints : s.completedTasks,
    }));

    // 计算平均值：取最近3个
    const recentVelocitySprints = velocitySprints.slice(0, 3);
    const averageVelocity =
      recentVelocitySprints.length > 0
        ? recentVelocitySprints.reduce((sum, s) => sum + s.velocityUnit, 0) /
          recentVelocitySprints.length
        : 0;

    // 判断趋势：比较前3个与后3个的均值（按时间正序后，前3=较早，后3=较新）
    // velocitySprints 目前按 endDate desc 排列，需要先 reverse 得到正序再比较
    const chronological = [...velocitySprints].reverse();
    let trend: 'up' | 'down' | 'stable' = 'stable';
    if (chronological.length >= 6) {
      const first3 = chronological.slice(0, 3); // 较早的3个
      const last3 = chronological.slice(3, 6);   // 较新的3个
      const first3Avg =
        first3.reduce((sum, s) => sum + s.velocityUnit, 0) / 3;
      const last3Avg =
        last3.reduce((sum, s) => sum + s.velocityUnit, 0) / 3;

      if (first3Avg > 0) {
        const changeRate = (last3Avg - first3Avg) / first3Avg;
        if (changeRate > 0.1) {
          trend = 'up';
        } else if (changeRate < -0.1) {
          trend = 'down';
        }
        // 否则保持 stable
      } else if (last3Avg > 0) {
        // 前3个为0但后3个有产出，视为增长
        trend = 'up';
      }
    } else if (chronological.length >= 2) {
      // Sprint 不足6个时，简单比较最近两个
      const latest = chronological[chronological.length - 1];
      const previous = chronological[chronological.length - 2];
      if (latest.velocityUnit > previous.velocityUnit) { trend = 'up'; }
      else if (latest.velocityUnit < previous.velocityUnit) { trend = 'down'; }
    }

    // 返回时标记是否使用了任务数 fallback
    res.json({
      success: true,
      data: {
        sprints: chronological, // 按时间正序返回
        averageVelocity: Math.round(averageVelocity * 10) / 10,
        trend,
        unit: hasAnyStoryPoints ? 'storyPoints' : 'tasks',
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取速度数据失败:');
    res.status(500).json({ success: false, error: { message: '获取速度数据失败' } });
  }
});

export default router;