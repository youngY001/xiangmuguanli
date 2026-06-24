import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';

const router = Router();
router.use(authenticate);

// GET /api/teams - 获取团队列表
router.get('/teams', async (req: Request, res: Response) => {
  try {
    const { departmentId } = req.query as Record<string, string>;
    const where: any = {};
    if (departmentId) where.departmentId = departmentId;

    const teams = await prisma.team.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        department: { select: { id: true, name: true } },
        leader: { select: { id: true, username: true, avatar: true } },
        _count: { select: { members: true } },
      },
    });

    res.json({ success: true, data: teams });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取团队列表失败' } });
  }
});

// POST /api/teams - 创建团队
router.post('/teams', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { name, description, departmentId, leaderId } = req.body;
    if (!name) {
      res.status(400).json({ success: false, error: { message: '团队名称为必填项' } });
      return;
    }

    const team = await prisma.team.create({
      data: {
        name, description: description || null,
        departmentId: departmentId || null,
        leaderId: leaderId || null,
      },
      include: {
        department: { select: { id: true, name: true } },
        leader: { select: { id: true, username: true } },
      },
    });

    res.status(201).json({ success: true, data: team });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建团队失败' } });
  }
});

// PUT /api/teams/:id - 更新团队
router.put('/teams/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.team.findUnique({ where: { id: req.params.id as string } });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '团队不存在' } });
      return;
    }

    const data: any = {};
    const { name, description, departmentId, leaderId } = req.body;
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (departmentId !== undefined) data.departmentId = departmentId;
    if (leaderId !== undefined) data.leaderId = leaderId;

    const team = await prisma.team.update({
      where: { id: req.params.id as string },
      data,
      include: {
        department: { select: { id: true, name: true } },
        leader: { select: { id: true, username: true } },
      },
    });
    res.json({ success: true, data: team });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新团队失败' } });
  }
});

// DELETE /api/teams/:id - 删除团队
router.delete('/teams/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.team.findUnique({
      where: { id: req.params.id as string },
      include: { _count: { select: { members: true } } },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '团队不存在' } });
      return;
    }
    if (existing._count.members > 0) {
      res.status(400).json({ success: false, error: { message: '团队中仍有成员，请先移除所有成员后再删除' } });
      return;
    }

    await prisma.team.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除团队失败' } });
  }
});

// PUT /api/teams/:id/members - 设置团队成员
router.put('/teams/:id/members', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { userIds } = req.body;
    if (!Array.isArray(userIds)) {
      res.status(400).json({ success: false, error: { message: 'userIds 必须为数组' } });
      return;
    }

    await prisma.$transaction([
      prisma.user.updateMany({ where: { teamId: req.params.id as string }, data: { teamId: null } }),
      prisma.user.updateMany({ where: { id: { in: userIds } }, data: { teamId: req.params.id as string } }),
    ]);

    res.json({ success: true, data: { memberCount: userIds.length } });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新团队成员失败' } });
  }
});

export default router;