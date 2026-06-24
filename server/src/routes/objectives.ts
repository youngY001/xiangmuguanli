import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

// GET /api/objectives - 获取目标列表（可选 projectId）
router.get('/objectives', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '20', projectId, status } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = {};
    if (projectId) where.projectId = projectId;
    if (status) where.status = status;

    const [objectives, total] = await Promise.all([
      prisma.objective.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          owner: { select: { id: true, username: true, avatar: true } },
          project: { select: { id: true, name: true } },
          keyResults: { orderBy: { sortOrder: 'asc' } },
          parent: { select: { id: true, title: true } },
          children: { select: { id: true, title: true, progress: true, status: true } },
        },
      }),
      prisma.objective.count({ where }),
    ]);

    res.json({
      success: true,
      data: objectives,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取目标列表失败' } });
  }
});

// POST /api/objectives - 创建目标
router.post('/objectives', authorize('create', 'Objective'), async (req: Request, res: Response) => {
  try {
    const { title, description, projectId, period, periodStart, periodEnd, ownerId, parentId } = req.body;
    if (!title || !ownerId) {
      res.status(400).json({ success: false, error: { message: '标题和负责人为必填项' } });
      return;
    }

    const objective = await prisma.objective.create({
      data: {
        title, description: description || null,
        projectId: projectId || null,
        period: period || 'quarterly',
        periodStart: periodStart ? new Date(periodStart) : null,
        periodEnd: periodEnd ? new Date(periodEnd) : null,
        ownerId, parentId: parentId || null,
      },
      include: {
        owner: { select: { id: true, username: true } },
        keyResults: true,
      },
    });

    res.status(201).json({ success: true, data: objective });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建目标失败' } });
  }
});

// PUT /api/objectives/:id - 更新目标
router.put('/objectives/:id', authorize('update', 'Objective'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { title, description, status, progress, period, periodStart, periodEnd, ownerId, parentId, projectId } = req.body;
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (status !== undefined) data.status = status;
    if (progress !== undefined) data.progress = progress;
    if (period !== undefined) data.period = period;
    if (periodStart !== undefined) data.periodStart = periodStart ? new Date(periodStart) : null;
    if (periodEnd !== undefined) data.periodEnd = periodEnd ? new Date(periodEnd) : null;
    if (ownerId !== undefined) data.ownerId = ownerId;
    if (parentId !== undefined) data.parentId = parentId;
    if (projectId !== undefined) data.projectId = projectId || null;

    const objective = await prisma.objective.update({
      where: { id: req.params.id as string },
      data,
      include: { owner: { select: { id: true, username: true } }, keyResults: true },
    });
    res.json({ success: true, data: objective });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新目标失败' } });
  }
});

// DELETE /api/objectives/:id - 删除目标
router.delete('/objectives/:id', authorize('delete', 'Objective'), async (req: Request, res: Response) => {
  try {
    await prisma.objective.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除目标失败' } });
  }
});

// ============ Key Results ============

// POST /api/objectives/:id/key-results - 为目标添加关键结果
router.post('/objectives/:id/key-results', authorize('update', 'Objective'), async (req: Request, res: Response) => {
  try {
    const { title, type, unit, target, sortOrder } = req.body;
    if (!title) {
      res.status(400).json({ success: false, error: { message: '关键结果标题为必填项' } });
      return;
    }

    const kr = await prisma.keyResult.create({
      data: {
        objectiveId: req.params.id as string,
        title, type: type || 'percentage',
        unit: unit || null,
        target: target !== undefined ? target : 100,
        sortOrder: sortOrder || 0,
      },
    });

    // 重新计算目标进度
    const allKrs = await prisma.keyResult.findMany({
      where: { objectiveId: req.params.id as string },
      select: { current: true, target: true },
    });
    const avgProgress = allKrs.length > 0
      ? Math.round(allKrs.reduce((sum, kr) => sum + (kr.target > 0 ? (kr.current / kr.target) * 100 : 0), 0) / allKrs.length)
      : 0;
    await prisma.objective.update({
      where: { id: req.params.id as string },
      data: { progress: avgProgress },
    });

    res.status(201).json({ success: true, data: kr });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建关键结果失败' } });
  }
});

// PUT /api/key-results/:id - 更新关键结果
router.put('/key-results/:id', authorize('update', 'Objective'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { title, type, unit, target, current, status, sortOrder } = req.body;
    if (title !== undefined) data.title = title;
    if (type !== undefined) data.type = type;
    if (unit !== undefined) data.unit = unit;
    if (target !== undefined) data.target = target;
    if (current !== undefined) data.current = current;
    if (status !== undefined) data.status = status;
    if (sortOrder !== undefined) data.sortOrder = sortOrder;

    const kr = await prisma.keyResult.update({
      where: { id: req.params.id as string },
      data,
    });

    // 重新计算目标进度
    const allKrs = await prisma.keyResult.findMany({
      where: { objectiveId: kr.objectiveId },
      select: { current: true, target: true },
    });
    const avgProgress = allKrs.length > 0
      ? Math.round(allKrs.reduce((sum, k) => sum + (k.target > 0 ? (k.current / k.target) * 100 : 0), 0) / allKrs.length)
      : 0;
    await prisma.objective.update({
      where: { id: kr.objectiveId },
      data: { progress: avgProgress },
    });

    res.json({ success: true, data: kr });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新关键结果失败' } });
  }
});

// DELETE /api/key-results/:id - 删除关键结果
router.delete('/key-results/:id', authorize('update', 'Objective'), async (req: Request, res: Response) => {
  try {
    await prisma.keyResult.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除关键结果失败' } });
  }
});

export default router;