import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { logAudit } from '../services/auditService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// GET /api/tasks/:taskId/time-entries - 获取任务的工时记录列表（分页）
router.get('/tasks/:taskId/time-entries', async (req: Request, res: Response) => {
  try {
    const { taskId } = req.params;
    const { page = '1', pageSize = '50' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(200, Math.max(1, parseInt(pageSize) || 50));
    const skip = (pageNum - 1) * size;

    const [timeEntries, total] = await Promise.all([
      prisma.timeEntry.findMany({
        where: { taskId: taskId as string },
        orderBy: { date: 'desc' },
        include: {
          user: { select: { id: true, username: true, avatar: true } },
          approver: { select: { id: true, username: true, avatar: true } },
        },
        skip,
        take: size,
      }),
      prisma.timeEntry.count({ where: { taskId: taskId as string } }),
    ]);

    res.json({
      success: true,
      data: timeEntries,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取工时记录失败' } });
  }
});

// POST /api/tasks/:taskId/time-entries - 填报工时
router.post('/tasks/:taskId/time-entries', async (req: Request, res: Response) => {
  try {
    const { taskId } = req.params;
    const { date, hours, description } = req.body;
    const userId = req.user?.id;

    logger.info({ taskId, date, hours, description }, '[TimeEntry Create] 收到请求');

    // 先检查 user 存在与否
    if (!userId) {
      logger.error({ user: req.user }, '[TimeEntry Create] 用户未登录');
      return res.status(401).json({
        success: false,
        error: { message: '用户未登录' },
      });
    }

    if (!date || hours === undefined || hours === null) {
      res.status(400).json({ success: false, error: { message: '日期和工时为必填项' } });
      return;
    }

    if (hours <= 0) {
      res.status(400).json({ success: false, error: { message: '工时必须大于0' } });
      return;
    }

    // 验证任务存在且未被删除
    const task = await prisma.task.findFirst({
      where: { id: taskId as string, deletedAt: null },
    });

    if (!task) {
      res.status(404).json({ success: false, error: { message: '任务不存在' } });
      return;
    }

    // 验证用户是否存在
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    logger.info({ data: task }, '[TimeEntry Create] 找到任务:');
    logger.info({ data: user }, '[TimeEntry Create] 找到用户:');

    if (!user) {
      return res.status(400).json({
        success: false,
        error: { message: '当前用户在数据库中不存在' },
      });
    }

    // 查找项目中的项目经理作为审批人
    const projectManager = await prisma.projectMember.findFirst({
      where: {
        projectId: task.projectId,
        role: 'project_manager',
      },
      select: { userId: true },
    });

    // 如果没有项目经理，找系统管理员
    let approverId = projectManager?.userId || null;
    if (!approverId) {
      const admin = await prisma.user.findFirst({
        where: { role: 'admin' },
        select: { id: true },
      });
      approverId = admin?.id || null;
    }

    logger.info({ data: approverId }, '[TimeEntry Create] 审批人:');

    const timeEntry = await prisma.timeEntry.create({
      data: {
        taskId: taskId as string,
        userId,
        date: new Date(date),
        hours,
        description: description || null,
        status: approverId ? 'pending_approval' : 'pending',
        approverId,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    logger.info({ data: timeEntry }, '[TimeEntry Create] 创建成功:');

    res.status(201).json({ success: true, data: timeEntry });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'time_entry',
      entityId: timeEntry.id,
      entityName: `${hours}h on task ${taskId}`,
      projectId: task.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[TimeEntry Create] 创建失败:');
    res.status(500).json({
      success: false,
      error: {
        message: '填报工时失败',
        detail: error instanceof Error ? error.message : String(error),
      },
    });
  }
});

// GET /api/my/time-entries - 获取当前用户的工时记录（支持日期范围筛选 + 分页）
router.get('/my/time-entries', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { startDate, endDate, page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = { userId };

    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        where.date.gte = new Date(startDate);
      }
      if (endDate) {
        where.date.lte = new Date(endDate);
      }
    }

    const [timeEntries, total] = await Promise.all([
      prisma.timeEntry.findMany({
        where,
        orderBy: { date: 'desc' },
        include: {
          task: { select: { id: true, title: true, projectId: true } },
          approver: { select: { id: true, username: true, avatar: true } },
        },
        skip,
        take: size,
      }),
      prisma.timeEntry.count({ where }),
    ]);

    res.json({
      success: true,
      data: timeEntries,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取我的工时记录失败' } });
  }
});

// GET /api/time-entries/stats - 获取所有项目工时统计
router.get('/time-entries/stats', async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, projectId } = req.query as Record<string, string>;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    // 构建查询条件
    const where: any = {};

    // 如果指定了项目，只查询该项目
    if (projectId && projectId !== 'all') {
      const tasks = await prisma.task.findMany({
        where: { projectId: projectId as string, deletedAt: null },
        select: { id: true },
      });
      const taskIds = tasks.map((t) => t.id);
      where.taskId = { in: taskIds };
    } else {
      // 查询用户所属项目的所有任务
      const projectMembers = await prisma.projectMember.findMany({
        where: { userId },
        select: { projectId: true },
      });
      const projectIds = projectMembers.map((pm) => pm.projectId);

      const tasks = await prisma.task.findMany({
        where: { projectId: { in: projectIds }, deletedAt: null },
        select: { id: true },
      });
      const taskIds = tasks.map((t) => t.id);
      where.taskId = { in: taskIds };
    }

    // 日期范围筛选
    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        where.date.gte = new Date(startDate);
      }
      if (endDate) {
        where.date.lte = new Date(endDate);
      }
    }

    const timeEntries = await prisma.timeEntry.findMany({
      where,
      orderBy: { date: 'desc' },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        task: {
          select: {
            id: true,
            title: true,
            project: { select: { id: true, name: true } },
          },
        },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    // 按用户分组统计
    let totalHours = 0;
    const userMap = new Map();

    for (const entry of timeEntries) {
      totalHours += entry.hours;
      const uid = entry.userId;
      if (!userMap.has(uid)) {
        userMap.set(uid, {
          userId: uid,
          username: entry.user.username,
          avatar: entry.user.avatar,
          totalHours: 0,
          entries: [] as typeof timeEntries,
        });
      }

      const userEntry = userMap.get(uid)!;
      userEntry.totalHours += entry.hours;
      userEntry.entries.push(entry);
    }

    res.json({
      success: true,
      data: {
        totalHours: Math.round(totalHours * 10) / 10,
        entries: Array.from(userMap.values()).map((u) => ({
          ...u,
          totalHours: Math.round(u.totalHours * 10) / 10,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取工时统计失败' } });
  }
});

// GET /api/projects/:projectId/time-entries - 获取项目工时统计
router.get('/projects/:projectId/time-entries', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { startDate, endDate } = req.query as Record<string, string>;

    const tasks = await prisma.task.findMany({
      where: { projectId: projectId as string, deletedAt: null },
      select: { id: true },
    });
    const taskIds = tasks.map((t) => t.id);

    if (taskIds.length === 0) {
      res.json({
        success: true,
        data: {
          totalHours: 0,
          entries: [],
        },
      });
      return;
    }

    const where: any = {
      taskId: { in: taskIds },
    };

    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        where.date.gte = new Date(startDate);
      }
      if (endDate) {
        where.date.lte = new Date(endDate);
      }
    }

    const timeEntries = await prisma.timeEntry.findMany({
      where,
      orderBy: { date: 'desc' },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        task: { select: { id: true, title: true } },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    const userMap = new Map<string, {
      userId: string;
      username: string;
      avatar: string | null;
      totalHours: number;
      entries: typeof timeEntries;
    }>();

    let totalHours = 0;

    for (const entry of timeEntries) {
      totalHours += entry.hours;
      const uid = entry.user.id;

      if (!userMap.has(uid)) {
        userMap.set(uid, {
          userId: uid,
          username: entry.user.username,
          avatar: entry.user.avatar,
          totalHours: 0,
          entries: [],
        });
      }

      const userEntry = userMap.get(uid)!;
      userEntry.totalHours += entry.hours;
      userEntry.entries.push(entry);
    }

    res.json({
      success: true,
      data: {
        totalHours: Math.round(totalHours * 10) / 10,
        entries: Array.from(userMap.values()).map((u) => ({
          ...u,
          totalHours: Math.round(u.totalHours * 10) / 10,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取项目工时统计失败' } });
  }
});

// PUT /api/time-entries/:id - 修改工时记录
router.put('/time-entries/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const existing = await prisma.timeEntry.findUnique({ where: { id: id as string } });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ success: false, error: { message: '只能修改自己的工时记录' } });
      return;
    }

    if (existing.status !== 'pending') {
      res.status(400).json({ success: false, error: { message: '只能修改待审批状态的工时记录' } });
      return;
    }

    const { date, hours, description } = req.body;
    const data: any = {};
    if (date !== undefined) {data.date = new Date(date);}
    if (hours !== undefined) {data.hours = hours;}
    if (description !== undefined) {data.description = description;}

    const updated = await prisma.timeEntry.update({
      where: { id: id as string },
      data,
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });

    // 审计日志（异步）
    const task = await prisma.task.findUnique({ where: { id: existing.taskId }, select: { projectId: true } });
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'time_entry',
      entityId: updated.id,
      entityName: `${updated.hours}h`,
      projectId: task?.projectId,
      changes: {
        date: { from: existing.date.toISOString(), to: updated.date.toISOString() },
        hours: { from: existing.hours, to: updated.hours },
      },
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '修改工时记录失败' } });
  }
});

// DELETE /api/time-entries/:id - 删除工时记录
router.delete('/time-entries/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const existing = await prisma.timeEntry.findUnique({
      where: { id: id as string },
      include: { task: { select: { projectId: true } } },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    if (existing.userId !== userId) {
      res.status(403).json({ success: false, error: { message: '只能删除自己的工时记录' } });
      return;
    }

    if (existing.status !== 'pending') {
      res.status(400).json({ success: false, error: { message: '只能删除待审批状态的工时记录' } });
      return;
    }

    await prisma.timeEntry.delete({ where: { id: id as string } });

    res.json({ success: true, data: null });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'time_entry',
      entityId: id as string,
      entityName: `${existing.hours}h`,
      projectId: existing.task?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除工时记录失败' } });
  }
});

// PUT /api/time-entries/:id/approve - 审批工时（自动同步成本）
router.put('/time-entries/:id/approve', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有项目经理或管理员才能审批工时' } });
      return;
    }

    const existing = await prisma.timeEntry.findUnique({
      where: { id: id as string },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    if (existing.status !== 'pending') {
      res.status(400).json({ success: false, error: { message: '该工时记录已处理' } });
      return;
    }

    // 获取关联任务的项目ID
    const taskInfo = await prisma.task.findUnique({
      where: { id: existing.taskId },
      select: { projectId: true },
    });

    const updated = await prisma.timeEntry.update({
      where: { id: id as string },
      data: {
        status: 'approved',
        approverId: userId,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: updated.id,
        entityName: updated.description || `${updated.hours}h by ${updated.user?.username || ''}`,
        projectId: taskInfo?.projectId,
        result: 'approved',
        approverId: userId,
      },
    }).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'APPROVE',
      entityType: 'time_entry',
      entityId: updated.id,
      entityName: `${updated.hours}h by ${updated.user?.username || ''}`,
      projectId: taskInfo?.projectId,
      req,
    }).catch(() => {});

    // 自动同步成本：创建 CostEntry（异步）
    syncLaborCost({
      id: existing.id,
      hours: existing.hours,
      date: existing.date,
      description: existing.description,
      taskId: existing.taskId,
      userId: existing.userId,
    }, 'approved').catch((err) => {
      logger.error({ err: err }, '[CostSync] 同步工时成本失败:');
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '审批工时失败' } });
  }
});

// PUT /api/time-entries/:id/reject - 驳回工时（删除成本条目）
router.put('/time-entries/:id/reject', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有项目经理或管理员才能驳回工时' } });
      return;
    }

    const existing = await prisma.timeEntry.findUnique({
      where: { id: id as string },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    if (existing.status !== 'pending') {
      res.status(400).json({ success: false, error: { message: '该工时记录已处理' } });
      return;
    }

    // 获取关联任务的项目ID
    const taskInfo = await prisma.task.findUnique({
      where: { id: existing.taskId },
      select: { projectId: true },
    });

    const updated = await prisma.timeEntry.update({
      where: { id: id as string },
      data: {
        status: 'rejected',
        approverId: userId,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        approver: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: updated.id,
        entityName: updated.description || `${updated.hours}h by ${updated.user?.username || ''}`,
        projectId: taskInfo?.projectId,
        result: 'rejected',
        approverId: userId,
      },
    }).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'REJECT',
      entityType: 'time_entry',
      entityId: updated.id,
      entityName: `${updated.hours}h by ${updated.user?.username || ''}`,
      projectId: taskInfo?.projectId,
      req,
    }).catch(() => {});

    // 删除之前可能关联的 CostEntry（异步）
    deleteLaborCostEntry(id as string, taskInfo?.projectId).catch((err) => {
      logger.error({ err: err }, '[CostSync] 删除成本条目失败:');
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '驳回工时失败' } });
  }
});

/**
 * 工时审批通过时自动创建人力成本条目
 */
async function syncLaborCost(
  timeEntry: { id: string; hours: number; date: Date; description: string | null; taskId: string; userId: string },
  status: string,
): Promise<void> {
  if (status !== 'approved') {return;}

  // 获取任务所属项目
  const task = await prisma.task.findUnique({
    where: { id: timeEntry.taskId },
    select: { projectId: true, title: true },
  });

  if (!task) {return;}

  // 查找项目预算
  const budget = await prisma.budget.findFirst({
    where: { projectId: task.projectId },
  });

  if (!budget) {return;} // 没有设置预算则跳过
  // 计算工时成本
  const laborRate = budget.laborRate || 0;
  const amount = laborRate > 0 ? timeEntry.hours * laborRate : 0;

  // 创建 CostEntry（如果费率有效）
  await prisma.costEntry.create({
    data: {
      budgetId: budget.id,
      category: 'labor',
      description: `工时: ${task.title} - ${timeEntry.description || timeEntry.hours + 'h'}`,
      amount,
      date: timeEntry.date,
      timeEntryId: timeEntry.id,
      createdById: timeEntry.userId,
      status: 'approved',
    },
  });
}

/**
 * 驳回/删除工时时，清理对应的 CostEntry
 */
async function deleteLaborCostEntry(timeEntryId: string, _projectId?: string): Promise<void> {
  await prisma.costEntry.deleteMany({
    where: { timeEntryId },
  });
}

export default router;