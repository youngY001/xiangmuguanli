import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit } from '../services/auditService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// ============ 常量 ============

const VALID_EPIC_STATUSES = ['planning', 'active', 'completed', 'archived'];
const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  planning: ['active', 'completed', 'archived'],
  active: ['completed', 'archived'],
  completed: ['archived'],
  archived: [],
};

// ============ Epic 列表相关 ============

// GET /api/projects/:projectId/epics - 获取项目 Epic 列表（支持搜索、过滤、排序、分页）
router.get('/projects/:projectId/epics', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const {
      search,
      status,
      sortBy = 'sortOrder',
      sortOrder = 'asc',
      page = '1',
      pageSize = '20',
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const size = Math.min(100, Math.max(5, parseInt(pageSize, 10) || 20));

    // 构建查询条件
    const where: Record<string, unknown> = {
      projectId: projectId as string,
      deletedAt: null,
    };

    if (status && VALID_EPIC_STATUSES.includes(status)) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    // 排序映射
    const orderBy: Record<string, string> = {};
    const validSortFields = ['sortOrder', 'title', 'status', 'createdAt', 'updatedAt', 'startDate', 'endDate'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'sortOrder';
    orderBy[sortField] = sortOrder === 'desc' ? 'desc' : 'asc';

    const [epics, total] = await Promise.all([
      prisma.epic.findMany({
        where: where as any,
        orderBy,
        skip: (pageNum - 1) * size,
        take: size,
        include: {
          _count: { select: { requirements: true } },
          requirements: {
            where: { deletedAt: null },
            select: {
              tasks: {
                where: { deletedAt: null },
                select: { status: true, progress: true, storyPoints: true },
              },
            },
          },
        },
      }),
      prisma.epic.count({ where: where as any }),
    ]);

    const data = epics.map((epic) => {
      const requirementCount = epic._count.requirements;
      // 汇总所有需求下的任务统计
      let totalTasks = 0;
      let doneTasks = 0;
      let totalStoryPoints = 0;
      for (const req of epic.requirements) {
        totalTasks += req.tasks.length;
        doneTasks += req.tasks.filter((t) => t.status === 'done').length;
        totalStoryPoints += req.tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      }

      const completionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { _count, requirements, ...rest } = epic;
      return {
        ...rest,
        requirementCount,
        totalTasks,
        doneTasks,
        totalStoryPoints,
        completionRate,
      };
    });

    res.json({ success: true, data, pagination: { page: pageNum, pageSize: size, total } });
  } catch (error) {
    logger.error({ err: error }, '获取 Epic 列表失败:');
    res.status(500).json({ success: false, error: { message: '获取 Epic 列表失败' } });
  }
});

// POST /api/projects/:projectId/epics - 创建 Epic
router.post(
  '/projects/:projectId/epics',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const { title, description, color, startDate, endDate, sortOrder } = req.body;

      if (!title || !title.trim()) {
        res.status(400).json({ success: false, error: { message: 'Epic 名称为必填项' } });
        return;
      }

      const epic = await prisma.epic.create({
        data: {
          projectId: projectId as string,
          title: title.trim(),
          description: description || null,
          color: color || '#1677ff',
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          sortOrder: sortOrder ?? 0,
        },
        include: {
          _count: { select: { requirements: true } },
        },
      });

      const { _count, ...rest } = epic;
      res.status(201).json({
        success: true,
        data: { ...rest, requirementCount: _count.requirements },
      });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'CREATE',
        entityType: 'epic',
        entityId: epic.id,
        entityName: title,
        projectId: projectId as string,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '创建 Epic 失败:');
      res.status(500).json({ success: false, error: { message: '创建 Epic 失败' } });
    }
  },
);

// ============ Epic 详情相关 ============

// GET /api/epics/:id - 获取 Epic 详情（含需求列表、任务进度）
router.get('/epics/:id', async (req: Request, res: Response) => {
  try {
    const epic = await prisma.epic.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        project: { select: { id: true, name: true } },
        requirements: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          include: {
            creator: { select: { id: true, username: true, avatar: true } },
            reviewer: { select: { id: true, username: true } },
            tasks: {
              where: { deletedAt: null },
              select: { id: true, status: true, progress: true, storyPoints: true },
            },
            _count: { select: { tasks: true } },
          },
        },
        _count: { select: { requirements: true } },
      },
    });

    if (!epic) {
      res.status(404).json({ success: false, error: { message: 'Epic 不存在或已删除' } });
      return;
    }

    // 计算统计数据
    const requirementCount = epic._count.requirements;
    const requirements = epic.requirements.map((req) => {
      const totalTasks = req._count.tasks;
      const doneTasks = req.tasks.filter((t) => t.status === 'done').length;
      const totalStoryPoints = req.tasks.reduce(
        (sum, t) => sum + (t.storyPoints || 0),
        0,
      );

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { _count, tasks, ...rest } = req;
      return {
        ...rest,
        totalTasks,
        doneTasks,
        completionRate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
        totalStoryPoints,
      };
    });

    // 汇总统计
    let totalTasks = 0;
    let doneTasks = 0;
    let totalStoryPoints = 0;
    for (const req of requirements) {
      totalTasks += req.totalTasks;
      doneTasks += req.doneTasks;
      totalStoryPoints += req.totalStoryPoints;
    }

    res.json({
      success: true,
      data: {
        ...epic,
        requirements,
        requirementCount,
        totalTasks,
        doneTasks,
        completionRate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
        totalStoryPoints,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取 Epic 详情失败:');
    res.status(500).json({ success: false, error: { message: '获取 Epic 详情失败' } });
  }
});

// PUT /api/epics/:id - 更新 Epic
router.put(
  '/epics/:id',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { title, description, color, status, startDate, endDate, sortOrder } = req.body;

      // 检查 Epic 是否存在
      const existing = await prisma.epic.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
        select: { id: true, title: true, status: true, projectId: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, error: { message: 'Epic 不存在或已删除' } });
        return;
      }

      // 校验状态流转
      if (status !== undefined && status !== existing.status) {
        if (!VALID_EPIC_STATUSES.includes(status)) {
          res.status(400).json({
            success: false,
            error: { message: `无效的状态值: ${status}，允许的状态: ${VALID_EPIC_STATUSES.join(', ')}` },
          });
          return;
        }
        const allowedNext = VALID_STATUS_TRANSITIONS[existing.status] || [];
        if (!allowedNext.includes(status)) {
          res.status(400).json({
            success: false,
            error: {
              message: `无效的状态流转: ${existing.status} → ${status}。允许的流转: ${allowedNext.length > 0 ? allowedNext.join(', ') : '无'}`,
            },
          });
          return;
        }
      }

      const data: Record<string, unknown> = {};
      if (title !== undefined) { data.title = title.trim(); }
      if (description !== undefined) { data.description = description; }
      if (color !== undefined) { data.color = color; }
      if (status !== undefined) { data.status = status; }
      if (startDate !== undefined) { data.startDate = startDate ? new Date(startDate) : null; }
      if (endDate !== undefined) { data.endDate = endDate ? new Date(endDate) : null; }
      if (sortOrder !== undefined) { data.sortOrder = sortOrder; }

      const epic = await prisma.epic.update({
        where: { id: req.params.id as string },
        data,
        include: {
          _count: { select: { requirements: true } },
        },
      });

      const { _count, ...rest } = epic as any;
      res.json({
        success: true,
        data: { ...rest, requirementCount: _count.requirements },
      });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'UPDATE',
        entityType: 'epic',
        entityId: req.params.id as string,
        entityName: epic.title,
        projectId: epic.projectId,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '更新 Epic 失败:');
      res.status(500).json({ success: false, error: { message: '更新 Epic 失败' } });
    }
  },
);

// DELETE /api/epics/:id - 删除 Epic（软删除）
router.delete(
  '/epics/:id',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const existing = await prisma.epic.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
        select: { id: true, title: true, projectId: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, error: { message: 'Epic 不存在或已删除' } });
        return;
      }

      await prisma.epic.update({
        where: { id: req.params.id as string },
        data: { deletedAt: new Date() },
      });

      res.json({ success: true, data: null });

      // 审计日志（异步）
      logAudit({
        userId: req.user!.id,
        action: 'DELETE',
        entityType: 'epic',
        entityId: req.params.id as string,
        entityName: existing.title,
        projectId: existing.projectId,
        req,
      }).catch(() => {});
    } catch (error) {
      logger.error({ err: error }, '删除 Epic 失败:');
      res.status(500).json({ success: false, error: { message: '删除 Epic 失败' } });
    }
  },
);

// ============ 批量操作 ============

// PATCH /api/epics/batch-reorder - 批量重排序
router.patch(
  '/epics/batch-reorder',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { items } = req.body as { items: { id: string; sortOrder: number }[] };

      if (!items || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ success: false, error: { message: 'items 必须为非空数组' } });
        return;
      }

      await prisma.$transaction(
        items.map((item) =>
          prisma.epic.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      res.json({ success: true, data: { updatedCount: items.length } });
    } catch (error) {
      logger.error({ err: error }, '批量重排序失败:');
      res.status(500).json({ success: false, error: { message: '批量重排序失败' } });
    }
  },
);

// PATCH /api/epics/batch-status - 批量状态变更
router.patch(
  '/epics/batch-status',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { ids, status } = req.body as { ids: string[]; status: string };

      if (!ids || !Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ success: false, error: { message: 'ids 必须为非空数组' } });
        return;
      }

      if (!VALID_EPIC_STATUSES.includes(status)) {
        res.status(400).json({ success: false, error: { message: `无效的状态值: ${status}` } });
        return;
      }

      await prisma.epic.updateMany({
        where: { id: { in: ids }, deletedAt: null },
        data: { status },
      });

      res.json({ success: true, data: { updatedCount: ids.length } });
    } catch (error) {
      logger.error({ err: error }, '批量状态变更失败:');
      res.status(500).json({ success: false, error: { message: '批量状态变更失败' } });
    }
  },
);

// POST /api/epics/:id/requirements - 批量添加需求到 Epic
router.post(
  '/epics/:id/requirements',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const epicId = req.params.id as string;
      const { requirementIds } = req.body;

      // 检查 Epic 是否存在
      const epic = await prisma.epic.findFirst({
        where: { id: epicId, deletedAt: null },
        select: { id: true },
      });

      if (!epic) {
        res.status(404).json({ success: false, error: { message: 'Epic 不存在或已删除' } });
        return;
      }

      if (!requirementIds || !Array.isArray(requirementIds) || requirementIds.length === 0) {
        res.status(400).json({ success: false, error: { message: 'requirementIds 必须为非空数组' } });
        return;
      }

      await prisma.requirement.updateMany({
        where: { id: { in: requirementIds }, deletedAt: null },
        data: { epicId },
      });

      res.json({ success: true, data: { addedCount: requirementIds.length } });
    } catch (error) {
      logger.error({ err: error }, '批量添加需求到 Epic 失败:');
      res.status(500).json({ success: false, error: { message: '批量添加需求到 Epic 失败' } });
    }
  },
);

// DELETE /api/epics/:id/requirements/:requirementId - 从 Epic 移除需求
router.delete(
  '/epics/:id/requirements/:requirementId',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { id: epicId, requirementId } = req.params;

      const requirement = await prisma.requirement.findFirst({
        where: {
          id: requirementId as string,
          epicId: epicId as string,
          deletedAt: null,
        },
      });

      if (!requirement) {
        res.status(404).json({ success: false, error: { message: '该需求不在此 Epic 中' } });
        return;
      }

      await prisma.requirement.update({
        where: { id: requirementId as string },
        data: { epicId: null },
      });

      res.json({ success: true, data: null });
    } catch (error) {
      logger.error({ err: error }, '从 Epic 移除需求失败:');
      res.status(500).json({ success: false, error: { message: '从 Epic 移除需求失败' } });
    }
  },
);

// ============ 跨项目查询 ============

// GET /api/epics - 获取所有项目的 Epic 列表（用于全局视图）
router.get('/epics', async (req: Request, res: Response) => {
  try {
    const { status, search, page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const size = Math.min(100, Math.max(5, parseInt(pageSize, 10) || 20));

    const where: Record<string, unknown> = { deletedAt: null };

    if (status && VALID_EPIC_STATUSES.includes(status)) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [epics, total] = await Promise.all([
      prisma.epic.findMany({
        where: where as any,
        orderBy: { updatedAt: 'desc' },
        skip: (pageNum - 1) * size,
        take: size,
        include: {
          project: { select: { id: true, name: true } },
          _count: { select: { requirements: true } },
        },
      }),
      prisma.epic.count({ where: where as any }),
    ]);

    const data = epics.map((epic) => {
      const { _count, ...rest } = epic;
      return { ...rest, requirementCount: _count.requirements };
    });

    res.json({ success: true, data, pagination: { page: pageNum, pageSize: size, total } });
  } catch (error) {
    logger.error({ err: error }, '获取 Epic 列表失败:');
    res.status(500).json({ success: false, error: { message: '获取 Epic 列表失败' } });
  }
});

export default router;