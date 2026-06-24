import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

router.get('/saved-views', async (req: Request, res: Response) => {
  try {
    const { entityType, projectId } = req.query;
    const userId = (req as any).user.userId;
    const where: any = {
      OR: [
        { userId, isShared: false },
        { isShared: true },
      ],
    };
    if (entityType) where.entityType = entityType as string;
    if (projectId) where.projectId = projectId as string;
    else where.projectId = null;

    const views = await prisma.savedView.findMany({
      where,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ success: true, data: views });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取视图失败' } });
  }
});

router.post('/saved-views', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { name, entityType, viewConfig, isDefault, isShared, projectId } = req.body;
    const view = await prisma.savedView.create({
      data: {
        name,
        entityType,
        viewConfig: typeof viewConfig === 'string' ? viewConfig : JSON.stringify(viewConfig),
        isDefault: isDefault || false,
        isShared: isShared || false,
        projectId: projectId || null,
        userId,
      },
    });
    res.status(201).json({ success: true, data: view });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建视图失败' } });
  }
});

router.put('/saved-views/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const existing = await prisma.savedView.findUnique({ where: { id: req.params.id as string } });
    if (!existing) { res.status(404).json({ success: false, error: { message: '视图不存在' } }); return; }
    if (existing.userId !== userId) { res.status(403).json({ success: false, error: { message: '无权修改' } }); return; }
    const { name, viewConfig, isDefault, isShared } = req.body;
    const view = await prisma.savedView.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(viewConfig !== undefined && { viewConfig: typeof viewConfig === 'string' ? viewConfig : JSON.stringify(viewConfig) }),
        ...(isDefault !== undefined && { isDefault }),
        ...(isShared !== undefined && { isShared }),
      },
    });
    res.json({ success: true, data: view });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新视图失败' } });
  }
});

router.delete('/saved-views/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const existing = await prisma.savedView.findUnique({ where: { id: req.params.id as string } });
    if (!existing) { res.status(404).json({ success: false, error: { message: '视图不存在' } }); return; }
    if (existing.userId !== userId) { res.status(403).json({ success: false, error: { message: '无权删除' } }); return; }
    await prisma.savedView.delete({ where: { id: req.params.id as string } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除视图失败' } });
  }
});

export default router;
