import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(authenticate);

// GET /api/approvals - 获取待审批列表
router.get('/approvals', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const projectId = req.query.projectId as string | undefined;

    const whereReq: Record<string, unknown> = {
      deletedAt: null,
      status: 'pending_review',
    };
    if (projectId) {
      whereReq.projectId = projectId;
    }

    const pendingRequirements = await prisma.requirement.findMany({
      where: whereReq as any,
      include: {
        project: { select: { id: true, name: true } },
        creator: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const timeEntryWhere: Record<string, unknown> = {
      status: 'pending_approval',
    };

    if (projectId) {
      timeEntryWhere.task = { projectId: projectId };
    }

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      timeEntryWhere.approverId = userId;
    }

    const pendingTimeEntries = await prisma.timeEntry.findMany({
      where: timeEntryWhere as any,
      include: {
        user: { select: { id: true, username: true } },
        task: {
          select: { id: true, title: true, project: { select: { id: true, name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // 查询待审批的花销条目
    const costEntryWhere: Record<string, unknown> = {
      status: 'pending_approval',
      deletedAt: null,
    };
    if (projectId) {
      costEntryWhere.budget = { projectId: projectId };
    }

    const pendingCostEntries = await prisma.costEntry.findMany({
      where: costEntryWhere as any,
      include: {
        budget: { select: { id: true, projectId: true, project: { select: { id: true, name: true } } } },
        createdBy: { select: { id: true, username: true, avatar: true } },
        categoryRel: { select: { id: true, name: true, color: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // 查询待审批的方案审查
    const schemeWhere: Record<string, unknown> = {
      deletedAt: null,
      status: { in: ['submitted', 'reviewing'] },
    };
    if (projectId) {
      schemeWhere.projectId = projectId;
    }
    if (userRole !== 'admin' && userRole !== 'project_manager') {
      schemeWhere.reviewerId = userId;
    }

    const pendingSchemes = await prisma.scheme.findMany({
      where: schemeWhere as any,
      include: {
        project: { select: { id: true, name: true } },
        createdBy: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        requirements: pendingRequirements.map((r) => ({
          id: r.id,
          title: r.title,
          priority: r.priority,
          projectName: r.project.name,
          projectId: r.projectId,
          creatorName: r.creator.username,
          reviewerId: r.reviewerId,
          reviewerName: r.reviewer?.username || null,
          createdAt: r.createdAt,
          type: 'requirement' as const,
        })),
        timeEntries: pendingTimeEntries.map((t) => ({
          id: t.id,
          description: t.description,
          hours: t.hours,
          userName: t.user.username,
          taskTitle: t.task?.title || '未知任务',
          projectName: t.task?.project?.name || '',
          projectId: t.task?.project?.id || '',
          date: t.date,
          createdAt: t.createdAt,
          type: 'time_entry' as const,
        })),
        costEntries: pendingCostEntries.map((c) => ({
          id: c.id,
          description: c.description,
          amount: c.amount,
          category: c.category,
          categoryName: c.categoryRel?.name || c.category,
          userName: c.createdBy.username,
          projectName: c.budget?.project?.name || '',
          projectId: c.budget?.projectId || '',
          date: c.date,
          createdAt: c.createdAt,
          type: 'cost_entry' as const,
        })),
        schemes: pendingSchemes.map((s) => ({
          id: s.id,
          title: s.title,
          status: s.status,
          priority: s.priority,
          projectName: s.project.name,
          projectId: s.projectId,
          creatorName: s.createdBy.username,
          reviewerId: s.reviewerId,
          reviewerName: s.reviewer?.username || null,
          submittedAt: s.submittedAt,
          createdAt: s.createdAt,
          type: 'scheme' as const,
        })),
        total: pendingRequirements.length + pendingTimeEntries.length + pendingCostEntries.length + pendingSchemes.length,
      },
    });
  } catch (err) {
    logger.error({ err }, '[Approval] 获取审批列表失败');
    res.status(500).json({ success: false, error: { message: '获取审批列表失败' } });
  }
});

// POST /api/approvals/requirement/:id/approve - 审批通过需求
router.post('/approvals/requirement/:id/approve', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote || null;

    const requirement = await prisma.requirement.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });
    if (!requirement) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }
    // 超级管理员和项目经理可以审批所有需求
    if (requirement.reviewerId && requirement.reviewerId !== userId && userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '该需求已指定审核人，您无权审批' } });
      return;
    }

    await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: { status: 'approved', reviewNote: reviewNote || null, reviewerId: userId },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: requirement.id,
        entityName: requirement.title,
        projectId: requirement.projectId,
        result: 'approved',
        reviewNote: reviewNote || null,
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: requirement.creatorId,
        title: '需求审核通过',
        content: `需求「${requirement.title}」已审核通过`,
        type: 'success',
        link: `/requirements?projectId=${requirement.projectId}`,
      },
    });

    logger.info({ id: req.params.id, userId }, '[Approval] 需求审批通过');
    logAudit({
      userId,
      action: 'APPROVE',
      entityType: 'requirement',
      entityId: requirement.id,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { status: { from: requirement.status, to: 'approved' } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 审批需求失败');
    res.status(500).json({ success: false, error: { message: '审批失败' } });
  }
});

// POST /api/approvals/requirement/:id/reject - 驳回需求
router.post('/approvals/requirement/:id/reject', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote;

    const requirement = await prisma.requirement.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });
    if (!requirement) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }
    // 超级管理员和项目经理可以驳回所有需求
    if (requirement.reviewerId && requirement.reviewerId !== userId && userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '该需求已指定审核人，您无权审批' } });
      return;
    }

    if (!reviewNote) {
      res.status(400).json({ success: false, error: { message: '驳回时必须提供审核意见' } });
      return;
    }

    await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: { status: 'rejected', reviewNote, reviewerId: userId },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: requirement.id,
        entityName: requirement.title,
        projectId: requirement.projectId,
        result: 'rejected',
        reviewNote,
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: requirement.creatorId,
        title: '需求被驳回',
        content: `需求「${requirement.title}」已被驳回，原因：${reviewNote}`,
        type: 'warning',
        link: `/requirements?projectId=${requirement.projectId}`,
      },
    });

    logger.info({ id: req.params.id, userId }, '[Approval] 需求被驳回');
    logAudit({
      userId,
      action: 'REJECT',
      entityType: 'requirement',
      entityId: requirement.id,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { status: { from: requirement.status, to: 'rejected' }, reviewNote: { from: null, to: reviewNote } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 驳回需求失败');
    res.status(500).json({ success: false, error: { message: '驳回失败' } });
  }
});

// POST /api/approvals/time-entry/:id/approve - 审批通过工时
router.post('/approvals/time-entry/:id/approve', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    // 构建查询条件 - 超级管理员和项目经理可以审批所有工时
    const whereCondition: Record<string, unknown> = {
      id: req.params.id as string,
      status: 'pending_approval',
    };

    // 如果不是超级管理员或项目经理，只能审批分配给自己的工时
    if (userRole !== 'admin' && userRole !== 'project_manager') {
      whereCondition.approverId = userId;
    }

    const entry = await prisma.timeEntry.findFirst({
      where: whereCondition as any,
      include: {
        task: { select: { projectId: true } },
        user: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    await prisma.timeEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'approved', approverId: userId },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: entry.id,
        entityName: entry.description || `${entry.hours}h - ${entry.user?.username || ''}`,
        projectId: entry.task?.projectId || null,
        result: 'approved',
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId, userRole }, '[Approval] 工时审批通过');
    logAudit({
      userId,
      action: 'APPROVE',
      entityType: 'time_entry',
      entityId: entry.id,
      entityName: entry.description || `${entry.hours}h`,
      projectId: entry.task?.projectId || undefined,
      changes: { status: { from: 'pending_approval', to: 'approved' } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 审批工时失败');
    res.status(500).json({ success: false, error: { message: '审批失败' } });
  }
});

// POST /api/approvals/time-entry/:id/reject - 驳回工时
router.post('/approvals/time-entry/:id/reject', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote || null;

    // 构建查询条件 - 超级管理员和项目经理可以驳回所有工时
    const whereCondition: Record<string, unknown> = {
      id: req.params.id as string,
      status: 'pending_approval',
    };

    // 如果不是超级管理员或项目经理，只能驳回分配给自己的工时
    if (userRole !== 'admin' && userRole !== 'project_manager') {
      whereCondition.approverId = userId;
    }

    const entry = await prisma.timeEntry.findFirst({
      where: whereCondition as any,
      include: {
        task: { select: { projectId: true } },
        user: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    await prisma.timeEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'rejected', approverId: userId },
    });

    // 创建审批记录（包含驳回意见）
    await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: entry.id,
        entityName: entry.description || `${entry.hours}h - ${entry.user?.username || ''}`,
        projectId: entry.task?.projectId || null,
        result: 'rejected',
        reviewNote: reviewNote,
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId, userRole }, '[Approval] 工时被驳回');
    logAudit({
      userId,
      action: 'REJECT',
      entityType: 'time_entry',
      entityId: entry.id,
      entityName: entry.description || `${entry.hours}h`,
      projectId: entry.task?.projectId || undefined,
      changes: { status: { from: 'pending_approval', to: 'rejected' } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 驳回工时失败');
    res.status(500).json({ success: false, error: { message: '驳回失败' } });
  }
});

// POST /api/approvals/cost-entry/:id/approve - 审批通过花销
router.post('/approvals/cost-entry/:id/approve', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote || null;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能审批花销' } });
      return;
    }

    const entry = await prisma.costEntry.findFirst({
      where: { id: req.params.id as string, deletedAt: null, status: 'pending_approval' },
      include: {
        budget: { select: { projectId: true } },
        createdBy: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '花销记录不存在或已处理' } });
      return;
    }

    await prisma.costEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'approved', approverId: userId, reviewNote: reviewNote || null },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'cost_entry',
        entityId: entry.id,
        entityName: entry.description,
        projectId: entry.budget?.projectId || null,
        result: 'approved',
        reviewNote: reviewNote || null,
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId, userRole }, '[Approval] 花销审批通过');
    logAudit({
      userId,
      action: 'APPROVE',
      entityType: 'cost_entry',
      entityId: entry.id,
      entityName: entry.description,
      projectId: entry.budget?.projectId || undefined,
      changes: { status: { from: 'pending_approval', to: 'approved' } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 审批花销失败');
    res.status(500).json({ success: false, error: { message: '审批花销失败' } });
  }
});

// POST /api/approvals/cost-entry/:id/reject - 驳回花销
router.post('/approvals/cost-entry/:id/reject', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能驳回花销' } });
      return;
    }

    if (!reviewNote) {
      res.status(400).json({ success: false, error: { message: '驳回时必须提供审核意见' } });
      return;
    }

    const entry = await prisma.costEntry.findFirst({
      where: { id: req.params.id as string, deletedAt: null, status: 'pending_approval' },
      include: {
        budget: { select: { projectId: true } },
        createdBy: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '花销记录不存在或已处理' } });
      return;
    }

    await prisma.costEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'rejected', approverId: userId, reviewNote },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'cost_entry',
        entityId: entry.id,
        entityName: entry.description,
        projectId: entry.budget?.projectId || null,
        result: 'rejected',
        reviewNote,
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId, userRole }, '[Approval] 花销被驳回');
    logAudit({
      userId,
      action: 'REJECT',
      entityType: 'cost_entry',
      entityId: entry.id,
      entityName: entry.description,
      projectId: entry.budget?.projectId || undefined,
      changes: { status: { from: 'pending_approval', to: 'rejected' } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 驳回花销失败');
    res.status(500).json({ success: false, error: { message: '驳回花销失败' } });
  }
});

// POST /api/approvals/requirement/:id/reverse - 反审需求
router.post('/approvals/requirement/:id/reverse', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能反审需求' } });
      return;
    }

    const requirement = await prisma.requirement.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!requirement) {
      res.status(404).json({ success: false, error: { message: '需求不存在' } });
      return;
    }

    if (requirement.status !== 'approved' && requirement.status !== 'rejected') {
      res.status(400).json({ success: false, error: { message: '只能反审已通过或已驳回的需求' } });
      return;
    }

    const previousStatus = requirement.status;

    await prisma.requirement.update({
      where: { id: req.params.id as string },
      data: { status: 'pending_review', reviewNote: null, reviewerId: null },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'requirement',
        entityId: requirement.id,
        entityName: requirement.title,
        projectId: requirement.projectId,
        result: 'reversed',
        reviewNote: null,
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: requirement.creatorId,
        title: '需求被反审',
        content: `需求「${requirement.title}」已被反审，状态恢复为待审核`,
        type: 'warning',
        link: `/requirements?projectId=${requirement.projectId}`,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 需求被反审');
    logAudit({
      userId,
      action: 'REVERSE',
      entityType: 'requirement',
      entityId: requirement.id,
      entityName: requirement.title,
      projectId: requirement.projectId,
      changes: { status: { from: previousStatus, to: 'pending_review' }, reviewNote: { from: requirement.reviewNote, to: null }, reviewerId: { from: requirement.reviewerId, to: null } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 反审需求失败');
    res.status(500).json({ success: false, error: { message: '反审失败' } });
  }
});

// POST /api/approvals/time-entry/:id/reverse - 反审工时
router.post('/approvals/time-entry/:id/reverse', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能反审工时' } });
      return;
    }

    const entry = await prisma.timeEntry.findFirst({
      where: { id: req.params.id as string },
      include: {
        task: { select: { projectId: true } },
        user: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '工时记录不存在' } });
      return;
    }

    if (entry.status !== 'approved' && entry.status !== 'rejected') {
      res.status(400).json({ success: false, error: { message: '只能反审已通过或已驳回的工时' } });
      return;
    }

    const previousStatus = entry.status;

    await prisma.timeEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'pending_approval', approverId: null },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'time_entry',
        entityId: entry.id,
        entityName: entry.description || `${entry.hours}h - ${entry.user?.username || ''}`,
        projectId: entry.task?.projectId || null,
        result: 'reversed',
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 工时被反审');
    logAudit({
      userId,
      action: 'REVERSE',
      entityType: 'time_entry',
      entityId: entry.id,
      entityName: entry.description || `${entry.hours}h`,
      projectId: entry.task?.projectId || undefined,
      changes: { status: { from: previousStatus, to: 'pending_approval' }, approverId: { from: entry.approverId, to: null } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 反审工时失败');
    res.status(500).json({ success: false, error: { message: '反审失败' } });
  }
});

// POST /api/approvals/cost-entry/:id/reverse - 反审花销
router.post('/approvals/cost-entry/:id/reverse', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能反审花销' } });
      return;
    }

    const entry = await prisma.costEntry.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        budget: { select: { projectId: true } },
        createdBy: { select: { username: true } },
      },
    });

    if (!entry) {
      res.status(404).json({ success: false, error: { message: '花销记录不存在' } });
      return;
    }

    if (entry.status !== 'approved' && entry.status !== 'rejected') {
      res.status(400).json({ success: false, error: { message: '只能反审已通过或已驳回的花销' } });
      return;
    }

    const previousStatus = entry.status;

    await prisma.costEntry.update({
      where: { id: req.params.id as string },
      data: { status: 'pending_approval', approverId: null, reviewNote: null },
    });

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'cost_entry',
        entityId: entry.id,
        entityName: entry.description,
        projectId: entry.budget?.projectId || null,
        result: 'reversed',
        approverId: userId,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 花销被反审');
    logAudit({
      userId,
      action: 'REVERSE',
      entityType: 'cost_entry',
      entityId: entry.id,
      entityName: entry.description,
      projectId: entry.budget?.projectId || undefined,
      changes: { status: { from: previousStatus, to: 'pending_approval' }, approverId: { from: entry.approverId, to: null }, reviewNote: { from: entry.reviewNote, to: null } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 反审花销失败');
    res.status(500).json({ success: false, error: { message: '反审失败' } });
  }
});

// POST /api/approvals/scheme/:id/reverse - 反审方案
router.post('/approvals/scheme/:id/reverse', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote || null;

    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能反审方案' } });
      return;
    }

    const scheme = await prisma.scheme.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    if (scheme.status !== 'approved' && scheme.status !== 'revision_needed') {
      res.status(400).json({ success: false, error: { message: '只能反审已通过或已驳回的方案' } });
      return;
    }

    const previousStatus = scheme.status;

    await prisma.scheme.update({
      where: { id: req.params.id as string },
      data: {
        status: 'submitted',
        reviewerId: null,
        reviewedAt: null,
        reviewNote: null,
      } as any,
    });

    // 创建 SchemeReview 记录
    await (prisma as any).schemeReview.create({
      data: {
        schemeId: scheme.id,
        action: 'reverse',
        reviewerId: userId,
        note: reviewNote,
      },
    }).catch(() => {});

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: scheme.id,
        entityName: scheme.title,
        projectId: scheme.projectId,
        result: 'reversed',
        reviewNote,
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: scheme.createdById,
        title: '方案被反审',
        content: `方案「${scheme.title}」已被反审，状态恢复为待审查`,
        type: 'warning',
        link: `/schemes?projectId=${scheme.projectId}`,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 方案被反审');
    logAudit({
      userId,
      action: 'REVERSE',
      entityType: 'scheme',
      entityId: scheme.id,
      entityName: scheme.title,
      projectId: scheme.projectId,
      changes: { status: { from: previousStatus, to: 'submitted' } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 反审方案失败');
    res.status(500).json({ success: false, error: { message: '反审失败' } });
  }
});

// POST /api/approvals/scheme/:id/approve - 审批通过方案
router.post('/approvals/scheme/:id/approve', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const scheme = await prisma.scheme.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    // 权限检查：管理员、项目经理或指定审查人可以审批
    if (userRole !== 'admin' && userRole !== 'project_manager' && scheme.reviewerId !== userId) {
      res.status(403).json({ success: false, error: { message: '您无权审批此方案' } });
      return;
    }

    if (scheme.status !== 'submitted' && scheme.status !== 'reviewing') {
      res.status(400).json({ success: false, error: { message: '方案状态不是待审批状态' } });
      return;
    }

    const previousStatus = scheme.status;

    await prisma.scheme.update({
      where: { id: req.params.id as string },
      data: {
        status: 'approved',
        reviewerId: userId,
        reviewedAt: new Date(),
      } as any,
    });

    // 创建 SchemeReview 记录
    await (prisma as any).schemeReview.create({
      data: {
        schemeId: scheme.id,
        action: 'approve',
        reviewerId: userId,
      },
    }).catch(() => {});

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: scheme.id,
        entityName: scheme.title,
        projectId: scheme.projectId,
        result: 'approved',
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: scheme.createdById,
        title: '方案审批通过',
        content: `方案「${scheme.title}」已审批通过`,
        type: 'success',
        link: `/schemes?projectId=${scheme.projectId}`,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 方案审批通过');
    logAudit({
      userId,
      action: 'APPROVE',
      entityType: 'scheme',
      entityId: scheme.id,
      entityName: scheme.title,
      projectId: scheme.projectId,
      changes: { status: { from: previousStatus, to: 'approved' } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 审批方案失败');
    res.status(500).json({ success: false, error: { message: '审批失败' } });
  }
});

// POST /api/approvals/scheme/:id/reject - 驳回方案
router.post('/approvals/scheme/:id/reject', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const reviewNote = req.body?.reviewNote;

    const scheme = await prisma.scheme.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    // 权限检查：管理员、项目经理或指定审查人可以驳回
    if (userRole !== 'admin' && userRole !== 'project_manager' && scheme.reviewerId !== userId) {
      res.status(403).json({ success: false, error: { message: '您无权驳回此方案' } });
      return;
    }

    if (scheme.status !== 'submitted' && scheme.status !== 'reviewing') {
      res.status(400).json({ success: false, error: { message: '方案状态不是待审批状态' } });
      return;
    }

    if (!reviewNote) {
      res.status(400).json({ success: false, error: { message: '驳回时必须提供审核意见' } });
      return;
    }

    const previousStatus = scheme.status;

    await prisma.scheme.update({
      where: { id: req.params.id as string },
      data: {
        status: 'revision_needed',
        reviewerId: userId,
        reviewedAt: new Date(),
        reviewNote,
      } as any,
    });

    // 创建 SchemeReview 记录
    await (prisma as any).schemeReview.create({
      data: {
        schemeId: scheme.id,
        action: 'reject',
        reviewerId: userId,
        comment: reviewNote,
      },
    }).catch(() => {});

    // 创建审批记录
    await prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: scheme.id,
        entityName: scheme.title,
        projectId: scheme.projectId,
        result: 'rejected',
        reviewNote,
        approverId: userId,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: scheme.createdById,
        title: '方案被驳回',
        content: `方案「${scheme.title}」已被驳回，原因：${reviewNote}`,
        type: 'warning',
        link: `/schemes?projectId=${scheme.projectId}`,
      },
    }).catch(() => {});

    logger.info({ id: req.params.id, userId }, '[Approval] 方案被驳回');
    logAudit({
      userId,
      action: 'REJECT',
      entityType: 'scheme',
      entityId: scheme.id,
      entityName: scheme.title,
      projectId: scheme.projectId,
      changes: { status: { from: previousStatus, to: 'revision_needed' }, reviewNote: { from: scheme.reviewNote, to: reviewNote } },
      req,
    }).catch(() => {});

    res.json({ success: true, data: null });
  } catch (err) {
    logger.error({ err, id: req.params.id }, '[Approval] 驳回方案失败');
    res.status(500).json({ success: false, error: { message: '驳回失败' } });
  }
});

export default router;
