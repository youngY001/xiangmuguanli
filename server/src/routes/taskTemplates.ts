import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/task-templates', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { projectId } = req.query;
    const where: any = {
      OR: [
        { userId, isShared: false },
        { isShared: true },
      ],
    };
    if (projectId) where.projectId = projectId as string;
    const templates = await prisma.taskTemplate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: templates });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取任务模板失败' } });
  }
});

router.post('/task-templates', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const template = await prisma.taskTemplate.create({
      data: { ...req.body, userId },
    });
    res.status(201).json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建任务模板失败' } });
  }
});

router.put('/task-templates/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const id = req.params.id as string;
    const existing = await prisma.taskTemplate.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      res.status(403).json({ success: false, error: { message: '无权修改' } });
      return;
    }
    const template = await prisma.taskTemplate.update({
      where: { id },
      data: req.body,
    });
    res.json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新任务模板失败' } });
  }
});

router.delete('/task-templates/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const id = req.params.id as string;
    const existing = await prisma.taskTemplate.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      res.status(403).json({ success: false, error: { message: '无权删除' } });
      return;
    }
    await prisma.taskTemplate.delete({ where: { id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除任务模板失败' } });
  }
});

export default router;
