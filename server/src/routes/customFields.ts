import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/projects/:projectId/custom-fields', async (req: Request, res: Response) => {
  try {
    const fields = await prisma.customField.findMany({
      where: { projectId: req.params.projectId as string },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, data: fields });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取自定义字段失败' } });
  }
});

router.post('/projects/:projectId/custom-fields', async (req: Request, res: Response) => {
  try {
    const { name, key, fieldType, options, required, entityType } = req.body;
    const field = await prisma.customField.create({
      data: {
        name,
        key,
        fieldType: fieldType || 'text',
        options,
        required: required || false,
        projectId: req.params.projectId as string,
        entityType: entityType || 'task',
      },
    });
    res.status(201).json({ success: true, data: field });
  } catch (error: any) {
    if (error.code === 'P2002') {
      res.status(409).json({ success: false, error: { message: '字段 key 已存在' } });
      return;
    }
    res.status(500).json({ success: false, error: { message: '创建自定义字段失败' } });
  }
});

router.put('/custom-fields/:id', async (req: Request, res: Response) => {
  try {
    const field = await prisma.customField.update({
      where: { id: req.params.id as string },
      data: req.body,
    });
    res.json({ success: true, data: field });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新自定义字段失败' } });
  }
});

router.delete('/custom-fields/:id', async (req: Request, res: Response) => {
  try {
    await prisma.customField.delete({ where: { id: req.params.id as string } });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除自定义字段失败' } });
  }
});

router.put('/entities/:entityId/custom-values', async (req: Request, res: Response) => {
  try {
    const { values } = req.body;
    const operations = Object.entries(values).map(([fieldId, value]) =>
      prisma.customFieldValue.upsert({
        where: { fieldId_entityId: { fieldId, entityId: req.params.entityId as string } },
        update: { value: value as string | null },
        create: { fieldId, entityId: req.params.entityId as string, value: value as string | null },
      })
    );
    await prisma.$transaction(operations);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '保存自定义字段值失败' } });
  }
});

export default router;
