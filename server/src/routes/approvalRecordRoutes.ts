import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(authenticate);

// GET /api/approval-records - 获取审批记录列表
router.get('/approval-records', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const { entityType, projectId, page = '1', pageSize = '20' } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10));
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize as string, 10)));

    const where: Record<string, unknown> = {};
    if (entityType) where.entityType = entityType as string;
    if (projectId) where.projectId = projectId as string;

    // 非管理员/项目经理只能看自己相关的审批记录
    if (userRole !== 'admin' && userRole !== 'project_manager') {
      where.OR = [
        { approverId: userId },
        { modifiedBy: userId },
      ];
    }

    const [records, total] = await Promise.all([
      prisma.approvalRecord.findMany({
        where: where as any,
        include: {
          approver: { select: { id: true, username: true, avatar: true } },
          modifier: { select: { id: true, username: true, avatar: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * pageSizeNum,
        take: pageSizeNum,
      }),
      prisma.approvalRecord.count({ where: where as any }),
    ]);

    res.json({
      success: true,
      data: records,
      pagination: { total, page: pageNum, pageSize: pageSizeNum },
    });
  } catch (err) {
    logger.error({ err }, '[ApprovalRecord] 获取审批记录失败');
    res.status(500).json({ success: false, error: { message: '获取审批记录失败' } });
  }
});

// GET /api/approval-records/:entityType/:entityId - 获取某个实体的审批记录
router.get('/approval-records/:entityType/:entityId', async (req: Request, res: Response) => {
  try {
    const { entityType, entityId } = req.params;

    const records = await prisma.approvalRecord.findMany({
      where: { entityType: entityType as string, entityId: entityId as string },
      include: {
        approver: { select: { id: true, username: true, avatar: true } },
        modifier: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: records });
  } catch (err) {
    logger.error({ err }, '[ApprovalRecord] 获取实体审批记录失败');
    res.status(500).json({ success: false, error: { message: '获取审批记录失败' } });
  }
});

// PUT /api/approval-records/:id/modify - 修改审批结果
router.put('/approval-records/:id/modify', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const { result, modifyNote } = req.body;

    // 只有管理员和项目经理可以修改审批结果
    if (userRole !== 'admin' && userRole !== 'project_manager') {
      res.status(403).json({ success: false, error: { message: '只有管理员或项目经理才能修改审批结果' } });
      return;
    }

    if (!result || !['approved', 'rejected'].includes(result)) {
      res.status(400).json({ success: false, error: { message: '审批结果必须为 approved 或 rejected' } });
      return;
    }

    if (!modifyNote || !modifyNote.trim()) {
      res.status(400).json({ success: false, error: { message: '修改审批结果时必须填写修改原因' } });
      return;
    }

    const record = await prisma.approvalRecord.findUnique({
      where: { id: req.params.id as string },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '审批记录不存在' } });
      return;
    }

    if (record.result === result) {
      res.status(400).json({ success: false, error: { message: '审批结果与当前一致，无需修改' } });
      return;
    }

    // 更新审批记录
    const updated = await prisma.approvalRecord.update({
      where: { id: req.params.id as string },
      data: {
        modifiedFrom: record.result,
        result,
        modifiedBy: userId,
        modifiedAt: new Date(),
        modifyNote: modifyNote.trim(),
      },
      include: {
        approver: { select: { id: true, username: true, avatar: true } },
        modifier: { select: { id: true, username: true, avatar: true } },
      },
    });

    // 同步更新原始实体的状态
    if (record.entityType === 'requirement') {
      await prisma.requirement.update({
        where: { id: record.entityId },
        data: {
          status: result,
          reviewNote: modifyNote.trim(),
          reviewerId: userId,
        },
      });
    } else if (record.entityType === 'time_entry') {
      await prisma.timeEntry.update({
        where: { id: record.entityId },
        data: {
          status: result,
          approverId: userId,
        },
      });
    } else if (record.entityType === 'cost_entry') {
      await prisma.costEntry.update({
        where: { id: record.entityId },
        data: {
          status: result,
          approverId: userId,
        },
      });
    }

    logger.info({ recordId: req.params.id as string, oldResult: record.result, newResult: result, userId }, '[ApprovalRecord] 修改审批结果');
    logAudit({
      userId,
      action: 'MODIFY_APPROVAL',
      entityType: record.entityType,
      entityId: record.entityId,
      entityName: record.entityName || undefined,
      projectId: record.projectId || undefined,
      changes: { result: { from: record.result, to: result }, modifyNote: { from: null, to: modifyNote.trim() } },
      req,
    }).catch(() => {});
    res.json({ success: true, data: updated });
  } catch (err) {
    logger.error({ err, id: req.params.id as string }, '[ApprovalRecord] 修改审批结果失败');
    res.status(500).json({ success: false, error: { message: '修改审批结果失败' } });
  }
});

export default router;
