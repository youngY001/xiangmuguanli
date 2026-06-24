import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(authenticate);

// ============ 风险等级计算 ============
function calcRiskLevel(probability: string, impact: string): string {
  const levels: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  const p = levels[probability] || 2;
  const i = levels[impact] || 2;
  const score = p * i;
  if (score >= 12) return 'critical';
  if (score >= 6) return 'high';
  if (score >= 3) return 'medium';
  return 'low';
}

// GET /api/projects/:projectId/risks - 获取项目风险列表
router.get('/projects/:projectId/risks', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { page = '1', pageSize = '20', status } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = { projectId };
    if (status) where.status = status;

    const [risks, total] = await Promise.all([
      prisma.risk.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          owner: { select: { id: true, username: true, avatar: true } },
        },
      }),
      prisma.risk.count({ where }),
    ]);

    res.json({
      success: true,
      data: risks,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取风险列表失败' } });
  }
});

// POST /api/projects/:projectId/risks - 创建风险
router.post('/projects/:projectId/risks', authorize('create', 'Risk', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { title, description, probability, impact, mitigation, ownerId } = req.body;

    if (!title || !ownerId) {
      res.status(400).json({ success: false, error: { message: '标题和负责人为必填项' } });
      return;
    }

    const riskLevel = calcRiskLevel(probability || 'medium', impact || 'medium');

    const risk = await prisma.risk.create({
      data: {
        projectId,
        title,
        description: description || null,
        probability: probability || 'medium',
        impact: impact || 'medium',
        riskLevel,
        mitigation: mitigation || null,
        ownerId,
      },
      include: {
        owner: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.status(201).json({ success: true, data: risk });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'risk',
      entityId: risk.id,
      entityName: title,
      projectId,
      req,
    }).catch(() => {});
  } catch {
    res.status(500).json({ success: false, error: { message: '创建风险失败' } });
  }
});

// PUT /api/risks/:id - 更新风险
router.put('/risks/:id', authorize('update', 'Risk'), async (req: Request, res: Response) => {
  try {
    const { title, description, probability, impact, status, mitigation, ownerId } = req.body;

    const existing = await prisma.risk.findUnique({
      where: { id: req.params.id as string },
      select: { probability: true, impact: true },
    });

    const data: any = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (probability !== undefined) data.probability = probability;
    if (impact !== undefined) data.impact = impact;
    if (mitigation !== undefined) data.mitigation = mitigation;
    if (ownerId !== undefined) data.ownerId = ownerId;
    if (status !== undefined) {
      data.status = status;
      if (status === 'closed') data.closedAt = new Date();
    }

    // 重新计算风险等级
    const p = probability || existing?.probability || 'medium';
    const i = impact || existing?.impact || 'medium';
    data.riskLevel = calcRiskLevel(p, i);

    const risk = await prisma.risk.update({
      where: { id: req.params.id as string },
      data,
      include: {
        owner: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: risk });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新风险失败' } });
  }
});

// DELETE /api/risks/:id - 删除风险
router.delete('/risks/:id', authorize('delete', 'Risk'), async (req: Request, res: Response) => {
  try {
    await prisma.risk.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除风险失败' } });
  }
});

// GET /api/risks/stats - 风险统计
router.get('/risks/stats', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.query as Record<string, string>;
    const where: any = {};
    if (projectId) where.projectId = projectId;

    const [total, byLevel, byStatus] = await Promise.all([
      prisma.risk.count({ where }),
      prisma.risk.groupBy({ by: ['riskLevel'], where, _count: { _all: true } }),
      prisma.risk.groupBy({ by: ['status'], where, _count: { _all: true } }),
    ]);

    res.json({
      success: true,
      data: {
        total,
        byLevel: Object.fromEntries(byLevel.map((r) => [r.riskLevel, r._count._all])),
        byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取风险统计失败' } });
  }
});

export default router;