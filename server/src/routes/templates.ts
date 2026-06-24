import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

router.get('/', async (_req: Request, res: Response) => {
  try {
    const templates = await prisma.reportTemplate.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: templates });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取模板列表失败' } });
  }
});

router.post('/', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const { name, type, content, isDefault } = req.body;
    if (!name || !type) {
      res.status(400).json({ success: false, error: { message: '名称和类型为必填项' } });
      return;
    }

    const template = await prisma.reportTemplate.create({
      data: { name, type, content: content || '{}', isDefault: isDefault || false },
    });

    res.status(201).json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建模板失败' } });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const template = await prisma.reportTemplate.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!template) {
      res.status(404).json({ success: false, error: { message: '模板不存在' } });
      return;
    }

    res.json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取模板失败' } });
  }
});

router.put('/:id', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const { name, type, content, isDefault } = req.body;
    const data: any = {};
    if (name !== undefined) {data.name = name;}
    if (type !== undefined) {data.type = type;}
    if (content !== undefined) {data.content = content;}
    if (isDefault !== undefined) {data.isDefault = isDefault;}

    const template = await prisma.reportTemplate.update({
      where: { id: req.params.id as string },
      data,
    });

    res.json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新模板失败' } });
  }
});

router.delete('/:id', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    await prisma.reportTemplate.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除模板失败' } });
  }
});

export default router;