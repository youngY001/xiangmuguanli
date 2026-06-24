import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// ============ 项目标签管理 ============

// GET /api/projects/:projectId/tags - 获取项目标签列表
router.get('/projects/:projectId/tags', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;

    const tags = await prisma.tag.findMany({
      where: { projectId: projectId as string },
      orderBy: { createdAt: 'asc' },
      include: {
        _count: { select: { tasks: true } },
      },
    });

    res.json({ success: true, data: tags });
  } catch (error) {
    logger.error({ err: error }, '获取标签列表失败:');
    res.status(500).json({ success: false, error: { message: '获取标签列表失败' } });
  }
});

// POST /api/projects/:projectId/tags - 创建标签
router.post('/projects/:projectId/tags', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { name, color } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: { message: '标签名称为必填项' } });
      return;
    }

    const existing = await prisma.tag.findFirst({
      where: { projectId: projectId as string, name },
    });

    if (existing) {
      res.status(409).json({ success: false, error: { message: '标签名称已存在' } });
      return;
    }

    const tag = await prisma.tag.create({
      data: {
        projectId: projectId as string,
        name,
        color: color || '#1677ff',
      },
    });

    res.status(201).json({ success: true, data: tag });
  } catch (error) {
    logger.error({ err: error }, '创建标签失败:');
    res.status(500).json({ success: false, error: { message: '创建标签失败' } });
  }
});

// DELETE /api/tags/:id - 删除标签（硬删除）
router.delete('/tags/:id', async (req: Request, res: Response) => {
  try {
    await prisma.tag.delete({
      where: { id: req.params.id as string },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '删除标签失败:');
    res.status(500).json({ success: false, error: { message: '删除标签失败' } });
  }
});

// ============ 任务标签关联 ============

// PUT /api/tasks/:id/tags - 设置任务标签（先删除旧关联再创建新关联）
router.put('/tasks/:id/tags', async (req: Request, res: Response) => {
  try {
    const { tagIds } = req.body;

    if (!Array.isArray(tagIds)) {
      res.status(400).json({ success: false, error: { message: 'tagIds 必须为数组' } });
      return;
    }

    await prisma.$transaction(async (tx) => {
      // 删除旧关联
      await tx.taskTag.deleteMany({
        where: { taskId: req.params.id as string },
      });

      // 创建新关联
      if (tagIds.length > 0) {
        await tx.taskTag.createMany({
          data: (tagIds as string[]).map((tagId: string) => ({
            taskId: req.params.id as string,
            tagId,
          })),
        });
      }
    });

    // 返回更新后的标签列表
    const taskTags = await prisma.taskTag.findMany({
      where: { taskId: req.params.id as string },
      include: {
        tag: true,
      },
    });

    res.json({
      success: true,
      data: taskTags.map((tt) => tt.tag),
    });
  } catch (error) {
    logger.error({ err: error }, '设置任务标签失败:');
    res.status(500).json({ success: false, error: { message: '设置任务标签失败' } });
  }
});

// GET /api/tasks/:id/tags - 获取任务标签
router.get('/tasks/:id/tags', async (req: Request, res: Response) => {
  try {
    const taskTags = await prisma.taskTag.findMany({
      where: { taskId: req.params.id as string },
      include: {
        tag: true,
      },
    });

    res.json({
      success: true,
      data: taskTags.map((tt) => tt.tag),
    });
  } catch (error) {
    logger.error({ err: error }, '获取任务标签失败:');
    res.status(500).json({ success: false, error: { message: '获取任务标签失败' } });
  }
});

export default router;