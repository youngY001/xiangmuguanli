import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { pushToUser, pushNotification } from '../services/socketService';
import { shouldPushNotification } from '../services/notificationPreferenceService';
import { logAudit } from '../services/auditService';
import { sendEmailToUser, shouldSendEmail } from '../services/emailService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// GET /api/requirements/pending - 获取所有待审核需求（审核工作台用，分页）
router.get('/requirements/pending', async (req: Request, res: Response) => {
  try {
    const { search = '', page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = {
      deletedAt: null,
      OR: [
        { status: 'pending_review' },
        { status: 'reviewing' },
        { status: 'final_review' },
      ],
    };

    if (search) {
      where.title = { contains: search };
    }

    const [requirements, total] = await Promise.all([
      prisma.requirement.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        include: {
          creator: { select: { id: true, username: true, avatar: true } },
          project: { select: { id: true, name: true } },
        },
        skip,
        take: size,
      }),
      prisma.requirement.count({ where }),
    ]);

    const data = requirements.map((r) => ({
      ...r,
      projectName: r.project.name,
    }));

    res.json({
      success: true,
      data,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取待审核需求失败' } });
  }
});

// GET /api/projects/:projectId/requirements - 获取项目需求列表
router.get('/projects/:projectId/requirements', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { page = '1', pageSize = '20', status, priority, search, sortField, sortOrder, parentId } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    const where: any = { projectId, deletedAt: null };

    if (status) {
      where.status = status;
    }

    if (priority) {
      where.priority = priority;
    }

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
      ];
    }

    // parentId 筛选：支持获取某个父需求的子需求，或只获取顶层需求
    if (parentId === 'null' || parentId === '') {
      where.parentId = null;
    } else if (parentId) {
      where.parentId = parentId;
    }

    // 构建排序
    const orderBy: Record<string, string>[] = [];
    if (sortField && sortOrder && ['asc', 'desc'].includes(sortOrder)) {
      orderBy.push({ [sortField]: sortOrder });
    }
    orderBy.push({ sortOrder: 'asc' }, { createdAt: 'desc' });

    const [requirements, total] = await Promise.all([
      prisma.requirement.findMany({
        where,
        skip,
        take: size,
        orderBy,
        include: {
          creator: { select: { id: true, username: true, avatar: true } },
          reviewer: { select: { id: true, username: true, avatar: true } },
          parent: { select: { id: true, title: true } },
          _count: { select: { tasks: true, children: true } },
        },
      }),
      prisma.requirement.count({ where }),
    ]);

    res.json({
      success: true,
      data: requirements,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取需求列表失败' } });
  }
});

// POST /api/projects/:projectId/requirements - 创建需求
router.post('/projects/:projectId/requirements', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { title, description, priority, storyPoints, epicId, tags, parentId } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '需求标题为必填项' } });
      return;
    }

    // 如果指定了 parentId，验证父需求存在且属于同一项目
    if (parentId) {
      const parentReq = await prisma.requirement.findFirst({
        where: { id: parentId, projectId, deletedAt: null },
      });
      if (!parentReq) {
        res.status(400).json({ success: false, error: { message: '父需求不存在或不属于当前项目' } });
        return;
      }
    }

    // 查找项目默认审核人（项目经理）
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { members: { where: { role: 'project_manager' }, select: { userId: true } } },
    });
    const defaultReviewerId = project?.members?.[0]?.userId || null;

    // 如果有 parentId，自动继承父需求的属性
    let inheritedEpicId = epicId || null;
    let inheritedPriority = priority || 'medium';
    let inheritedTags = Array.isArray(tags) ? tags : [];
    if (parentId) {
      const parentReq = await prisma.requirement.findUnique({ where: { id: parentId } });
      if (parentReq) {
        if (!epicId && parentReq.epicId) inheritedEpicId = parentReq.epicId;
        if (!priority) inheritedPriority = parentReq.priority;
        if (!tags || (Array.isArray(tags) && tags.length === 0)) inheritedTags = parentReq.tags;
      }
    }

    const requirement = await prisma.requirement.create({
      data: {
        projectId,
        title,
        description: description || null,
        priority: inheritedPriority,
        storyPoints: storyPoints || null,
        epicId: inheritedEpicId,
        tags: inheritedTags,
        parentId: parentId || null,
        creatorId: req.user!.id,
        reviewerId: defaultReviewerId,
        status: 'pending_review',
      },
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        parent: { select: { id: true, title: true } },
        _count: { select: { tasks: true, children: true } },
      },
    });

    res.status(201).json({ success: true, data: requirement });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'requirement',
      entityId: requirement.id,
      entityName: title,
      projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建需求失败' } });
  }
});

// GET /api/requirements/:id - 获取需求详情
router.get('/requirements/:id', async (req: Request, res: Response) => {
  try {
    const requirement = await prisma.requirement.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        epic: { select: { id: true, title: true, color: true } },
        parent: { select: { id: true, title: true, status: true } },
        children: {
          include: {
            creator: { select: { id: true, username: true, avatar: true } },
            _count: { select: { tasks: true } },
          },
          orderBy: { sortOrder: 'asc' },
        },
        tasks: {
          include: {
            assignees: {
              include: { user: { select: { id: true, username: true, avatar: true } } },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        project: { select: { id: true, name: true } },
      },
    });

    if (!requirement) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    res.json({ success: true, data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取需求详情失败' } });
  }
});

// GET /api/requirements/:id/schemes - 获取需求关联的方案列表
router.get('/requirements/:id/schemes', async (req: Request, res: Response) => {
  try {
    const associations = await prisma.schemeAssociation.findMany({
      where: { entityType: 'requirement', entityId: req.params.id as string },
      select: { schemeId: true },
    });
    const schemeIds = associations.map((a) => a.schemeId);
    if (schemeIds.length === 0) {
      res.json({ success: true, data: [] });
      return;
    }
    const schemes = await prisma.scheme.findMany({
      where: { id: { in: schemeIds } },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        createdAt: true,
        updatedAt: true,
        createdBy: { select: { id: true, username: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: schemes });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取关联方案失败' } });
  }
});

// PUT /api/requirements/:id - 更新需求
router.put('/requirements/:id', async (req: Request, res: Response) => {
  try {
    const { title, description, priority, status, sortOrder, storyPoints, epicId, tags, reviewLevel, parentId } = req.body;

    const data: any = {};
    if (title !== undefined) { data.title = title; }
    if (description !== undefined) { data.description = description; }
    if (priority !== undefined) { data.priority = priority; }
    if (status !== undefined) { data.status = status; }
    if (sortOrder !== undefined) { data.sortOrder = sortOrder; }
    if (storyPoints !== undefined) { data.storyPoints = storyPoints; }
    if (epicId !== undefined) { data.epicId = epicId; }
    if (tags !== undefined) { data.tags = Array.isArray(tags) ? tags : []; }
    if (reviewLevel !== undefined) { data.reviewLevel = reviewLevel; }
    if (parentId !== undefined) { data.parentId = parentId || null; }

    const requirement = await prisma.requirement.update({
      where: { id: req.params.id as string },
      data,
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        _count: { select: { tasks: true } },
      },
    });

    res.json({ success: true, data: requirement });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'requirement',
      entityId: req.params.id as string,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { updatedFields: { from: null, to: Object.keys(req.body) } },
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新需求失败' } });
  }
});

// DELETE /api/requirements/:id - 删除需求（软删除）
router.delete('/requirements/:id', authorize('delete', 'Requirement'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.requirement.findUnique({ where: { id: req.params.id as string }, select: { title: true, projectId: true } });
    await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'requirement',
      entityId: req.params.id as string,
      entityName: existing?.title,
      projectId: existing?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除需求失败' } });
  }
});

// PATCH /api/requirements/batch-update - 批量更新需求
router.patch('/requirements/batch-update', async (req: Request, res: Response) => {
  try {
    const { requirementIds, data } = req.body as {
      requirementIds: string[];
      data: {
        status?: string;
        priority?: string;
        assigneeId?: string;
      };
    };

    if (!requirementIds || !Array.isArray(requirementIds) || requirementIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'requirementIds 必须为非空数组' } });
      return;
    }

    if (!data || Object.keys(data).length === 0) {
      res.status(400).json({ success: false, error: { message: 'data 不能为空' } });
      return;
    }

    await prisma.requirement.updateMany({
      where: { id: { in: requirementIds }, deletedAt: null },
      data,
    });

    res.json({ success: true, data: { updatedCount: requirementIds.length } });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '批量更新需求失败' } });
  }
});

// DELETE /api/requirements/batch-delete - 批量软删除需求
router.delete('/requirements/batch-delete', async (req: Request, res: Response) => {
  try {
    const { requirementIds } = req.body as { requirementIds: string[] };

    if (!requirementIds || !Array.isArray(requirementIds) || requirementIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'requirementIds 必须为非空数组' } });
      return;
    }

    await prisma.requirement.updateMany({
      where: { id: { in: requirementIds }, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: { deletedCount: requirementIds.length } });

    // 审计日志（异步）
    const reqs = await prisma.requirement.findMany({
      where: { id: { in: requirementIds } },
      select: { id: true, title: true, projectId: true },
    });
    for (const r of reqs) {
      logAudit({
        userId: req.user!.id,
        action: 'DELETE',
        entityType: 'requirement',
        entityId: r.id,
        entityName: r.title,
        projectId: r.projectId,
        req,
      }).catch(() => {});
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '批量删除需求失败' } });
  }
});

// PUT /api/requirements/:id/review - 审核需求（支持多级审核）
router.put('/requirements/:id/review', authorize('manage', 'Requirement'), async (req: Request, res: Response) => {
  try {
    const { status, reviewNote } = req.body;
    const userId = req.user!.id;

    const existing = await prisma.requirement.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id: existing.projectId },
      include: {
        members: {
          where: { role: { in: ['project_manager', 'admin'] } },
          select: { userId: true, role: true },
        },
      },
    });

    const pmMembers = project?.members?.filter((m) => m.role === 'project_manager') || [];
    const adminMembers = project?.members?.filter((m) => m.role === 'admin') || [];
    const hasMultiLevel = pmMembers.length > 0 && adminMembers.length > 0;
    const isPm = pmMembers.some((m) => m.userId === userId);
    const isAdmin = req.user!.role === 'admin' || adminMembers.some((m) => m.userId === userId);

    if (status === 'reviewing') {
      if (!isPm && !isAdmin) {
        res.status(403).json({ success: false, error: { message: '仅项目负责人可开始初审' } });
        return;
      }
      if (existing.status !== 'pending_review') {
        res.status(400).json({ success: false, error: { message: '仅待审核状态的需求可开始初审' } });
        return;
      }
      const requirement = await prisma.requirement.update({
        where: { id: req.params.id as string },
        data: { status: 'reviewing', reviewerId: userId, reviewLevel: 1 },
        include: {
          creator: { select: { id: true, username: true, avatar: true } },
          reviewer: { select: { id: true, username: true, avatar: true } },
          _count: { select: { tasks: true } },
        },
      });
      res.json({ success: true, data: requirement });
      logAudit({
        userId, action: 'UPDATE', entityType: 'requirement',
        entityId: requirement.id, entityName: requirement.title,
        projectId: requirement.projectId,
        changes: { status: { from: 'pending_review', to: 'reviewing' } }, req,
      }).catch(() => {});
      return;
    }

    if (status === 'final_review') {
      if (!isAdmin) {
        res.status(403).json({ success: false, error: { message: '仅系统管理员可开始终审' } });
        return;
      }
      if (existing.status !== 'reviewing') {
        res.status(400).json({ success: false, error: { message: '仅初审中的需求可进入终审' } });
        return;
      }
      const requirement = await prisma.requirement.update({
        where: { id: req.params.id as string },
        data: { status: 'final_review', reviewerId: userId, reviewLevel: 2 },
        include: {
          creator: { select: { id: true, username: true, avatar: true } },
          reviewer: { select: { id: true, username: true, avatar: true } },
          _count: { select: { tasks: true } },
        },
      });
      res.json({ success: true, data: requirement });
      logAudit({
        userId, action: 'UPDATE', entityType: 'requirement',
        entityId: requirement.id, entityName: requirement.title,
        projectId: requirement.projectId,
        changes: { status: { from: 'reviewing', to: 'final_review' } }, req,
      }).catch(() => {});
      return;
    }

    if (!status || !['approved', 'rejected'].includes(status)) {
      res.status(400).json({ success: false, error: { message: '审核状态必须为 approved、rejected、reviewing 或 final_review' } });
      return;
    }

    if (hasMultiLevel && existing.status === 'reviewing' && !isAdmin) {
      res.status(403).json({ success: false, error: { message: '该项目需要管理员终审，请提交终审' } });
      return;
    }

    const finalReviewLevel = existing.reviewLevel + 1;
    const requirement = await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: {
        status,
        reviewNote: reviewNote || null,
        reviewerId: userId,
        reviewLevel: finalReviewLevel,
      },
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        _count: { select: { tasks: true } },
      },
    });

    prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: requirement.id,
        entityName: requirement.title,
        projectId: requirement.projectId,
        result: status,
        reviewNote: reviewNote || null,
        approverId: userId,
      },
    }).catch(() => {});

    res.json({ success: true, data: requirement });

    logAudit({
      userId: req.user!.id,
      action: status === 'approved' ? 'APPROVE' : 'REJECT',
      entityType: 'requirement',
      entityId: requirement.id,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { status: { from: existing.status, to: status }, reviewNote: { from: null, to: reviewNote || null } },
      req,
    }).catch(() => {});

    try {
      const creatorId = requirement.creatorId ?? requirement.creator?.id;
      if (creatorId && creatorId !== req.user!.id) {
        const statusText = status === 'approved' ? '已通过' : '已驳回';
        const notificationType = status === 'approved' ? 'requirement_approved' : 'requirement_rejected';

        pushToUser(creatorId, 'requirement:reviewed', {
          requirementId: requirement.id,
          title: requirement.title,
          status: status as 'approved' | 'rejected',
          reviewNote: reviewNote || undefined,
        });

        const shouldPush = await shouldPushNotification(creatorId, notificationType);
        const notification = await prisma.notification.create({
          data: {
            userId: creatorId,
            title: `需求审核${statusText}`,
            content: `您的需求 "${requirement.title}" 已被${statusText}${reviewNote ? `，审核意见: ${reviewNote}` : ''}`,
            type: notificationType,
            link: `/projects/${requirement.projectId}`,
          },
        });

        if (shouldPush) {
          pushNotification(creatorId, {
            id: notification.id,
            title: notification.title,
            content: notification.content,
            type: notification.type,
            link: notification.link || undefined,
          });
        }

        shouldSendEmail(creatorId, 'emailTaskAssigned').then((sendEmail) => {
          if (sendEmail) {
            sendEmailToUser(creatorId, `[需求审核${statusText}] ${requirement.title}`, getRequirementReviewEmailHtml(requirement.title, statusText, reviewNote));
          }
        });
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 需求审核推送失败:');
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '审核需求失败' } });
  }
});

// POST /api/requirements/:id/tasks - 从需求创建任务
router.post('/requirements/:id/tasks', async (req: Request, res: Response) => {
  try {
    const requirementId = req.params.id as string;
    const { title, description, priority, assigneeIds } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '任务标题为必填项' } });
      return;
    }

    const existing = await prisma.requirement.findFirst({
      where: { id: requirementId, deletedAt: null },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    const task = await prisma.task.create({
      data: {
        title,
        description: description || null,
        priority: priority || 'medium',
        projectId: existing.projectId,
        requirementId,
      },
    });

    if (assigneeIds && Array.isArray(assigneeIds) && assigneeIds.length > 0) {
      await prisma.taskAssignee.createMany({
        data: assigneeIds.map((userId: string) => ({
          taskId: task.id,
          userId,
        })),
      });
    }

    const fullTask = await prisma.task.findUnique({
      where: { id: task.id },
      include: {
        assignees: {
          include: { user: { select: { id: true, username: true, avatar: true } } },
        },
      },
    });

    res.status(201).json({ success: true, data: fullTask });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'task',
      entityId: task.id,
      entityName: title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '从需求创建任务失败' } });
  }
});

// PUT /api/requirements/:id/sort - 更新排序
router.put('/requirements/:id/sort', async (req: Request, res: Response) => {
  try {
    const { sortOrder } = req.body;

    if (sortOrder === undefined || sortOrder === null) {
      res.status(400).json({ success: false, error: { message: 'sortOrder 为必填项' } });
      return;
    }

    const requirement = await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: { sortOrder },
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        _count: { select: { tasks: true, children: true } },
      },
    });

    res.json({ success: true, data: requirement });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新排序失败' } });
  }
});

// GET /api/requirements/:id/children - 获取子需求列表（含完成度统计）
router.get('/requirements/:id/children', async (req: Request, res: Response) => {
  try {
    const parentId = req.params.id as string;

    const parent = await prisma.requirement.findFirst({
      where: { id: parentId, deletedAt: null },
    });
    if (!parent) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    const children = await prisma.requirement.findMany({
      where: { parentId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        _count: { select: { tasks: true, children: true } },
      },
    });

    const totalChildren = children.length;
    const approvedChildren = children.filter((c) => c.status === 'approved').length;
    const completionRate = totalChildren > 0 ? Math.round((approvedChildren / totalChildren) * 100) : 0;

    res.json({
      success: true,
      data: {
        children,
        stats: {
          total: totalChildren,
          approved: approvedChildren,
          completionRate,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取子需求列表失败' } });
  }
});

// POST /api/requirements/:id/split - 拆分需求（创建子需求，自动继承父需求属性）
router.post('/requirements/:id/split', async (req: Request, res: Response) => {
  try {
    const parentId = req.params.id as string;
    const { children: childItems } = req.body as {
      children: Array<{
        title: string;
        description?: string;
        priority?: string;
        storyPoints?: number;
      }>;
    };

    if (!childItems || !Array.isArray(childItems) || childItems.length === 0) {
      res.status(400).json({ success: false, error: { message: '子需求列表不能为空' } });
      return;
    }

    const parent = await prisma.requirement.findFirst({
      where: { id: parentId, deletedAt: null },
    });
    if (!parent) {
      res.status(404).json({ success: false, error: { message: '父需求不存在' } });
      return;
    }

    // 查找项目默认审核人
    const project = await prisma.project.findUnique({
      where: { id: parent.projectId },
      include: { members: { where: { role: 'project_manager' }, select: { userId: true } } },
    });
    const defaultReviewerId = project?.members?.[0]?.userId || null;

    const createdChildren: any[] = [];
    for (const item of childItems) {
      if (!item.title) continue;

      const child = await prisma.requirement.create({
        data: {
          projectId: parent.projectId,
          epicId: parent.epicId,
          parentId,
          title: item.title,
          description: item.description || null,
          priority: item.priority || parent.priority,
          storyPoints: item.storyPoints || null,
          tags: parent.tags,
          creatorId: req.user!.id,
          reviewerId: defaultReviewerId,
          status: 'pending_review',
        },
        include: {
          creator: { select: { id: true, username: true, avatar: true } },
          parent: { select: { id: true, title: true } },
          _count: { select: { tasks: true, children: true } },
        },
      });
      createdChildren.push(child);
    }

    res.status(201).json({ success: true, data: createdChildren });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'requirement',
      entityId: parentId,
      entityName: parent.title,
      projectId: parent.projectId,
      changes: { action: 'split', childCount: createdChildren.length },
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '拆分需求失败' } });
  }
});

// PUT /api/requirements/:id/move - 移动需求到新的父需求下
router.put('/requirements/:id/move', async (req: Request, res: Response) => {
  try {
    const requirementId = req.params.id as string;
    const { newParentId } = req.body as { newParentId: string | null };

    const requirement = await prisma.requirement.findFirst({
      where: { id: requirementId, deletedAt: null },
    });
    if (!requirement) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    // 验证不能将自己设为自己的子需求
    if (newParentId === requirementId) {
      res.status(400).json({ success: false, error: { message: '不能将需求移动到自身下' } });
      return;
    }

    // 验证新的父需求存在且属于同一项目
    if (newParentId) {
      const newParent = await prisma.requirement.findFirst({
        where: { id: newParentId, projectId: requirement.projectId, deletedAt: null },
      });
      if (!newParent) {
        res.status(400).json({ success: false, error: { message: '目标父需求不存在或不属于当前项目' } });
        return;
      }

      // 防止循环引用：检查新父需求是否是当前需求的子孙
      let checkId: string | null = newParentId;
      while (checkId) {
        if (checkId === requirementId) {
          res.status(400).json({ success: false, error: { message: '不能将需求移动到其子需求下，会产生循环引用' } });
          return;
        }
        const checkReq = await prisma.requirement.findUnique({ where: { id: checkId }, select: { parentId: true } });
        checkId = checkReq?.parentId || null;
      }
    }

    const updated = await prisma.requirement.update({
      where: { id: requirementId },
      data: { parentId: newParentId || null },
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        parent: { select: { id: true, title: true } },
        _count: { select: { tasks: true, children: true } },
      },
    });

    res.json({ success: true, data: updated });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'requirement',
      entityId: requirementId,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { parentId: { from: requirement.parentId, to: newParentId } },
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '移动需求失败' } });
  }
});

// GET /api/projects/:projectId/requirements-tree - 获取项目需求树（递归包含子需求）
router.get('/projects/:projectId/requirements-tree', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;

    // 获取项目所有未删除的需求
    const allRequirements = await prisma.requirement.findMany({
      where: { projectId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        _count: { select: { tasks: true, children: true } },
      },
    });

    // 构建树形结构
    const reqMap = new Map<string, any>();
    const roots: any[] = [];

    for (const req of allRequirements) {
      reqMap.set(req.id, { ...req, children: [] });
    }

    for (const req of allRequirements) {
      const node = reqMap.get(req.id)!;
      if (req.parentId && reqMap.has(req.parentId)) {
        reqMap.get(req.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    res.json({ success: true, data: roots });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取需求树失败' } });
  }
});

export default router;

// ========== 邮件模板辅助函数 ==========

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getRequirementReviewEmailHtml(title: string, statusText: string, reviewNote?: string): string {
  const noteHtml = reviewNote ? `<p>审核意见：${escapeHtml(reviewNote)}</p>` : '';
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1677ff;">项目管理系统</h2>
      <p>您的需求 "<strong>${escapeHtml(title)}</strong>" 已被<strong>${escapeHtml(statusText)}</strong>。</p>
      ${noteHtml}
      <p>请登录系统查看详情。</p>
    </div>`;
}