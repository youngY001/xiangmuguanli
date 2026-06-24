import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/projects/:projectId/baselines', async (req: Request<{ projectId: string }>, res: Response) => {
  try {
    const baselines = await prisma.baseline.findMany({
      where: { projectId: req.params.projectId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: baselines });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取基线列表失败' } });
  }
});

router.post('/projects/:projectId/baselines', async (req: Request<{ projectId: string }>, res: Response) => {
  try {
    const { name } = req.body;
    const tasks = await prisma.task.findMany({
      where: { projectId: req.params.projectId, deletedAt: null },
      select: {
        id: true,
        title: true,
        startDate: true,
        endDate: true,
        status: true,
        progress: true,
        priority: true,
      },
    });
    const baseline = await prisma.baseline.create({
      data: {
        name: name || `基线 ${new Date().toLocaleDateString('zh-CN')}`,
        projectId: req.params.projectId,
        snapshotData: JSON.stringify(tasks),
      },
    });
    res.status(201).json({ success: true, data: baseline });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建基线失败' } });
  }
});

router.delete('/baselines/:id', async (req: Request<{ id: string }>, res: Response) => {
  try {
    await prisma.baseline.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除基线失败' } });
  }
});

export default router;
