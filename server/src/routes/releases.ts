import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit } from '../services/auditService';

const router = Router();
router.use(authenticate);

// GET /api/projects/:projectId/releases - 获取项目发布列表
router.get('/projects/:projectId/releases', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where = { projectId };

    const [releases, total] = await Promise.all([
      prisma.release.findMany({
        where,
        skip,
        take: size,
        orderBy: { releaseDate: 'desc' },
        include: {
          sprint: { select: { id: true, name: true } },
          createdBy: { select: { id: true, username: true } },
        },
      }),
      prisma.release.count({ where }),
    ]);

    res.json({
      success: true,
      data: releases,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取发布列表失败' } });
  }
});

// POST /api/projects/:projectId/releases - 创建发布
router.post('/projects/:projectId/releases', authorize('create', 'Release', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const { version, name, description, status, releaseDate, notes, sprintId } = req.body;
    if (!version || !name) {
      res.status(400).json({ success: false, error: { message: '版本号和名称为必填项' } });
      return;
    }

    const release = await prisma.release.create({
      data: {
        projectId: req.params.projectId as string,
        version, name,
        description: description || null,
        status: status || 'planned',
        releaseDate: releaseDate ? new Date(releaseDate) : null,
        notes: notes || null,
        sprintId: sprintId || null,
        createdById: req.user!.id,
      },
      include: {
        sprint: { select: { id: true, name: true } },
        createdBy: { select: { id: true, username: true } },
      },
    });

    res.status(201).json({ success: true, data: release });
    logAudit({ userId: req.user!.id, action: 'CREATE', entityType: 'release', entityId: release.id, entityName: version, projectId: req.params.projectId as string, req }).catch(() => {});
  } catch {
    res.status(500).json({ success: false, error: { message: '创建发布失败' } });
  }
});

// PUT /api/releases/:id - 更新发布
router.put('/releases/:id', authorize('update', 'Release'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { version, name, description, status, releaseDate, notes, sprintId } = req.body;
    if (version !== undefined) data.version = version;
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (status !== undefined) data.status = status;
    if (notes !== undefined) data.notes = notes;
    if (sprintId !== undefined) data.sprintId = sprintId;
    if (releaseDate !== undefined) data.releaseDate = releaseDate ? new Date(releaseDate) : null;

    const release = await prisma.release.update({
      where: { id: req.params.id as string },
      data,
      include: {
        sprint: { select: { id: true, name: true } },
        createdBy: { select: { id: true, username: true } },
      },
    });
    res.json({ success: true, data: release });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新发布失败' } });
  }
});

// DELETE /api/releases/:id - 删除发布
router.delete('/releases/:id', authorize('delete', 'Release'), async (req: Request, res: Response) => {
  try {
    await prisma.release.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除发布失败' } });
  }
});

export default router;