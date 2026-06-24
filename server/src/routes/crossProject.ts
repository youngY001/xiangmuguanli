import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/cross-project/tasks', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { status, priority, assigneeId, projectIds } = req.query;

    const memberProjects = await prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    });
    const accessibleProjectIds = memberProjects.map(m => m.projectId);

    let filteredProjectIds = accessibleProjectIds;
    if (projectIds) {
      const requested = (projectIds as string).split(',');
      filteredProjectIds = accessibleProjectIds.filter(id => requested.includes(id));
    }

    const where: any = { projectId: { in: filteredProjectIds }, deletedAt: null };
    if (status) where.status = { in: (status as string).split(',') };
    if (priority) where.priority = { in: (priority as string).split(',') };
    if (assigneeId) where.assignees = { some: { userId: assigneeId as string } };

    const tasks = await prisma.task.findMany({
      where,
      include: {
        project: { select: { id: true, name: true } },
        assignees: { include: { user: { select: { id: true, username: true, avatar: true } } } },
        tags: { include: { tag: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });

    res.json({ success: true, data: tasks });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取跨项目任务失败' } });
  }
});

router.get('/cross-project/milestones', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { projectIds } = req.query;

    const memberProjects = await prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    });
    const accessibleProjectIds = memberProjects.map(m => m.projectId);

    let filteredProjectIds = accessibleProjectIds;
    if (projectIds) {
      const requested = (projectIds as string).split(',');
      filteredProjectIds = accessibleProjectIds.filter(id => requested.includes(id));
    }

    const milestones = await prisma.milestone.findMany({
      where: { projectId: { in: filteredProjectIds }, deletedAt: null },
      include: {
        project: { select: { id: true, name: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    res.json({ success: true, data: milestones });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取跨项目里程碑失败' } });
  }
});

router.get('/cross-project/projects', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;

    const memberProjects = await prisma.projectMember.findMany({
      where: { userId },
      select: { projectId: true },
    });
    const accessibleProjectIds = memberProjects.map(m => m.projectId);

    const projects = await prisma.project.findMany({
      where: { id: { in: accessibleProjectIds }, deletedAt: null },
      select: { id: true, name: true, status: true },
      orderBy: { name: 'asc' },
    });

    res.json({ success: true, data: projects });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取跨项目列表失败' } });
  }
});

export default router;
