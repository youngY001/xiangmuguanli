import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

// 有效的状态转换映射
const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ['in_progress'],
  in_progress: ['completed', 'pending'],
  completed: ['in_progress'],
};

// GET /api/projects/:projectId/milestones - 获取里程碑列表（支持分页、筛选、排序）
router.get('/projects/:projectId/milestones', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const {
      status, search, sortBy = 'sortOrder', sortDir = 'asc',
      page = '1', pageSize = '100',
    } = req.query;

    const where: any = {
      projectId: projectId as string,
      deletedAt: null,
    };

    if (status && typeof status === 'string' && status !== 'all') {
      where.status = status;
    }
    if (search && typeof search === 'string') {
      where.name = { contains: search, mode: 'insensitive' };
    }

    // 排序
    const orderBy: any = {};
    const allowedSortFields = ['sortOrder', 'dueDate', 'name', 'status', 'createdAt', 'progress', 'priority'];
    const field = allowedSortFields.includes(sortBy as string) ? (sortBy as string) : 'sortOrder';
    const dir = sortDir === 'desc' ? 'desc' : 'asc';
    orderBy[field] = dir;
    if (field !== 'sortOrder') {
      orderBy.sortOrder = 'asc';
    }

    // 服务端分页
    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize as string, 10) || 100));
    const skip = (pageNum - 1) * pageSizeNum;

    // 并行获取总数和数据
    const [total, milestones] = await Promise.all([
      prisma.milestone.count({ where }),
      prisma.milestone.findMany({
        where,
        orderBy,
        skip,
        take: pageSizeNum,
        include: {
          _count: { select: { tasks: true } },
          // include tasks for progress computation inline
          tasks: {
            where: { deletedAt: null },
            select: { status: true, progress: true },
          },
        },
      }),
    ]);

    // 消除N+1：从已include的tasks计算进度
    const milestonesWithStats = milestones.map((m) => {
      const tasks = m.tasks || [];
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter(
        (t) => t.status === 'done' || t.status === 'completed',
      ).length;
      const computedProgress =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : m.progress;
      const isOverdue =
        m.dueDate && new Date(m.dueDate) < new Date() && m.status !== 'completed';

      const { tasks: _tasks, ...rest } = m;
      return {
        ...rest,
        taskStats: { total: totalTasks, completed: completedTasks },
        progress: computedProgress,
        isOverdue,
      };
    });

    res.json({
      success: true,
      data: milestonesWithStats,
      pagination: {
        page: pageNum,
        pageSize: pageSizeNum,
        total,
        totalPages: Math.ceil(total / pageSizeNum),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取里程碑列表失败' } });
  }
});

// GET /api/milestones/:id - 获取单个里程碑详情（含依赖关系）
router.get('/milestones/:id', async (req: Request, res: Response) => {
  try {
    const milestone = await prisma.milestone.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        _count: { select: { tasks: true } },
        tasks: {
          where: { deletedAt: null },
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            progress: true,
            assignees: {
              select: {
                user: { select: { id: true, username: true, avatar: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        predecessors: {
          include: {
            predecessor: { select: { id: true, name: true, status: true, dueDate: true, priority: true } },
          },
        },
        successors: {
          include: {
            successor: { select: { id: true, name: true, status: true, dueDate: true, priority: true } },
          },
        },
      },
    });

    if (!milestone) {
      res.status(404).json({ success: false, error: { message: '里程碑不存在' } });
      return;
    }

    const isOverdue =
      milestone.dueDate && new Date(milestone.dueDate) < new Date() && milestone.status !== 'completed';

    const completedTasks = milestone.tasks.filter(
      (t) => t.status === 'done' || t.status === 'completed',
    ).length;
    const totalTasks = milestone.tasks.length;
    const computedProgress =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : milestone.progress;

    res.json({
      success: true,
      data: {
        ...milestone,
        taskStats: { total: totalTasks, completed: completedTasks },
        progress: computedProgress,
        isOverdue,
        // 展平依赖关系
        dependsOn: milestone.predecessors.map((d) => d.predecessor),
        dependedBy: milestone.successors.map((d) => d.successor),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取里程碑详情失败' } });
  }
});

// POST /api/projects/:projectId/milestones - 创建里程碑
router.post(
  '/projects/:projectId/milestones',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params;
      const { name, description, dueDate, status, priority, tags } = req.body;

      if (!name || !name.trim()) {
        res.status(400).json({ success: false, error: { message: '里程碑名称为必填项' } });
        return;
      }

      const maxSort = await prisma.milestone.aggregate({
        where: { projectId: projectId as string, deletedAt: null },
        _max: { sortOrder: true },
      });

      const milestone = await prisma.milestone.create({
        data: {
          projectId: projectId as string,
          name: name.trim(),
          description: description || null,
          dueDate: dueDate ? new Date(dueDate) : null,
          status: status || 'pending',
          priority: priority || 'medium',
          tags: Array.isArray(tags) ? tags : [],
          sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
        },
        include: {
          _count: { select: { tasks: true } },
        },
      });

      res.status(201).json({ success: true, data: milestone });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '创建里程碑失败' } });
    }
  },
);

// PUT /api/milestones/:id - 更新里程碑
router.put('/milestones/:id', authorize('manage', 'Milestone'), async (req: Request, res: Response) => {
  try {
    const {
      name, description, dueDate, status, actualStartDate, actualEndDate,
      sortOrder, progress, priority, tags, deletedAt,
    } = req.body;

    const existing = await prisma.milestone.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '里程碑不存在' } });
      return;
    }

    // 状态转换校验（仅在非恢复操作时执行）
    if (status && status !== existing.status && deletedAt === undefined) {
      const allowed = VALID_TRANSITIONS[existing.status] || [];
      if (!allowed.includes(status)) {
        res.status(400).json({
          success: false,
          error: {
            message: `不允许从「${existing.status}」直接变更为「${status}」，允许的变更为: ${allowed.join(', ')}`,
          },
        });
        return;
      }
    }

    const data: any = {};
    if (name !== undefined) { data.name = name.trim(); }
    if (description !== undefined) { data.description = description || null; }
    if (dueDate !== undefined) { data.dueDate = dueDate ? new Date(dueDate) : null; }
    if (status !== undefined) { data.status = status; }
    if (actualStartDate !== undefined) { data.actualStartDate = actualStartDate ? new Date(actualStartDate) : null; }
    if (actualEndDate !== undefined) { data.actualEndDate = actualEndDate ? new Date(actualEndDate) : null; }
    if (sortOrder !== undefined) { data.sortOrder = sortOrder; }
    if (progress !== undefined) { data.progress = Math.max(0, Math.min(100, progress)); }
    if (priority !== undefined) { data.priority = priority; }
    if (tags !== undefined) { data.tags = Array.isArray(tags) ? tags : []; }

    // 支持恢复操作（撤销删除）
    if (deletedAt === null) {
      data.deletedAt = null;
    }

    // 状态变更时自动记录日期
    if (status === 'completed' && existing.status !== 'completed') {
      data.actualEndDate = data.actualEndDate || new Date();
    }
    if (status === 'in_progress' && existing.status === 'pending' && !existing.actualStartDate) {
      data.actualStartDate = data.actualStartDate || new Date();
    }

    const milestone = await prisma.milestone.update({
      where: { id: req.params.id as string },
      data,
      include: {
        _count: { select: { tasks: true } },
      },
    });

    res.json({ success: true, data: milestone });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新里程碑失败' } });
  }
});

// PATCH /api/milestones/reorder - 批量重排里程碑
router.patch(
  '/milestones/reorder',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const { items } = req.body as { items: { id: string; sortOrder: number }[] };

      if (!Array.isArray(items)) {
        res.status(400).json({ success: false, error: { message: '参数格式错误' } });
        return;
      }

      await prisma.$transaction(
        items.map((item) =>
          prisma.milestone.update({
            where: { id: item.id },
            data: { sortOrder: item.sortOrder },
          }),
        ),
      );

      res.json({ success: true, data: null });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '重排里程碑失败' } });
    }
  },
);

// POST /api/milestones/batch-delete - 批量删除里程碑（事务包装）
router.post(
  '/milestones/batch-delete',
  authorize('delete', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const { ids } = req.body as { ids: string[] };

      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ success: false, error: { message: '请选择要删除的里程碑' } });
        return;
      }

      await prisma.milestone.updateMany({
        where: { id: { in: ids }, deletedAt: null },
        data: { deletedAt: new Date() },
      });

      res.json({ success: true, data: { deletedCount: ids.length } });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '批量删除里程碑失败' } });
    }
  },
);

// POST /api/milestones/batch-status - 批量修改状态
router.post(
  '/milestones/batch-status',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const { ids, status } = req.body as { ids: string[]; status: string };

      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({ success: false, error: { message: '请选择里程碑' } });
        return;
      }

      const validStatuses = ['pending', 'in_progress', 'completed'];
      if (!validStatuses.includes(status)) {
        res.status(400).json({ success: false, error: { message: '无效的状态值' } });
        return;
      }

      const updateData: any = { status };
      if (status === 'completed') {
        updateData.actualEndDate = new Date();
      }

      await prisma.milestone.updateMany({
        where: { id: { in: ids }, deletedAt: null },
        data: updateData,
      });

      res.json({ success: true, data: { updatedCount: ids.length } });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '批量修改状态失败' } });
    }
  },
);

// DELETE /api/milestones/:id - 删除里程碑（软删除）
router.delete(
  '/milestones/:id',
  authorize('delete', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const existing = await prisma.milestone.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
      });
      if (!existing) {
        res.status(404).json({ success: false, error: { message: '里程碑不存在' } });
        return;
      }

      await prisma.milestone.update({
        where: { id: req.params.id as string },
        data: { deletedAt: new Date() },
      });
      res.json({ success: true, data: null });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '删除里程碑失败' } });
    }
  },
);

// PUT /api/milestones/:id/restore - 恢复已删除的里程碑
router.put(
  '/milestones/:id/restore',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const existing = await prisma.milestone.findFirst({
        where: { id: req.params.id as string, deletedAt: { not: null } },
      });
      if (!existing) {
        res.status(404).json({ success: false, error: { message: '未找到可恢复的里程碑' } });
        return;
      }

      const restored = await prisma.milestone.update({
        where: { id: req.params.id as string },
        data: { deletedAt: null },
      });
      res.json({ success: true, data: restored });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '恢复里程碑失败' } });
    }
  },
);

// ===== 里程碑依赖关系管理 =====

// GET /api/milestones/:id/dependencies - 获取里程碑依赖关系
router.get('/milestones/:id/dependencies', async (req: Request, res: Response) => {
  try {
    const [predecessors, successors] = await Promise.all([
      prisma.milestoneDependency.findMany({
        where: { successorId: req.params.id as string },
        include: {
          predecessor: { select: { id: true, name: true, status: true, dueDate: true, priority: true } },
        },
      }),
      prisma.milestoneDependency.findMany({
        where: { predecessorId: req.params.id as string },
        include: {
          successor: { select: { id: true, name: true, status: true, dueDate: true, priority: true } },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        dependsOn: predecessors.map((d) => d.predecessor),
        dependedBy: successors.map((d) => d.successor),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取依赖关系失败' } });
  }
});

// POST /api/milestones/:id/dependencies - 添加依赖关系
router.post(
  '/milestones/:id/dependencies',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      const { predecessorId } = req.body;
      if (!predecessorId) {
        res.status(400).json({ success: false, error: { message: 'predecessorId 为必填项' } });
        return;
      }

      // 禁止自依赖
      if (predecessorId === req.params.id) {
        res.status(400).json({ success: false, error: { message: '不能将里程碑设置为自身的依赖' } });
        return;
      }

      // 检查循环依赖：如果 successorId 已经是 predecessorId 的前置，则形成循环
      const cycle = await prisma.milestoneDependency.findFirst({
        where: { predecessorId: req.params.id as string, successorId: predecessorId },
      });
      if (cycle) {
        res.status(400).json({ success: false, error: { message: '添加此依赖会形成循环依赖' } });
        return;
      }

      const dep = await prisma.milestoneDependency.create({
        data: {
          predecessorId,
          successorId: req.params.id as string,
        },
      });

      res.status(201).json({ success: true, data: dep });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        res.status(409).json({ success: false, error: { message: '该依赖关系已存在' } });
        return;
      }
      res.status(500).json({ success: false, error: { message: '添加依赖关系失败' } });
    }
  },
);

// DELETE /api/milestones/dependencies/:depId - 删除依赖关系
router.delete(
  '/milestones/dependencies/:depId',
  authorize('manage', 'Milestone'),
  async (req: Request, res: Response) => {
    try {
      await prisma.milestoneDependency.delete({
        where: { id: req.params.depId as string },
      });
      res.json({ success: true, data: null });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '删除依赖关系失败' } });
    }
  },
);

export default router;