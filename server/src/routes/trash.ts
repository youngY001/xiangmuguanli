import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

// 实体类型到 Prisma 模型的映射
const entityModelMap: Record<string, any> = {
  project: prisma.project,
  task: prisma.task,
  requirement: prisma.requirement,
  milestone: prisma.milestone,
  report: prisma.report,
  template: prisma.reportTemplate,
};

// 每个实体类型的可展示字段
const entitySelectMap: Record<string, any> = {
  project: { id: true, name: true, deletedAt: true, status: true },
  task: { id: true, title: true, deletedAt: true, status: true },
  requirement: { id: true, title: true, deletedAt: true, status: true },
  milestone: { id: true, name: true, deletedAt: true, dueDate: true },
  report: { id: true, title: true, deletedAt: true, type: true },
  template: { id: true, name: true, deletedAt: true, type: true },
};

// 实体类型的标题字段名
const entityTitleField: Record<string, string> = {
  project: 'name',
  task: 'title',
  requirement: 'title',
  milestone: 'name',
  report: 'title',
  template: 'name',
};

// GET /api/trash - 获取回收站列表
router.get('/', async (req: Request, res: Response) => {
  try {
    const { type, page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);

    // 需要查询的实体类型
    const typesToQuery = type && entityModelMap[type]
      ? [type]
      : Object.keys(entityModelMap);

    // 并行查询所有类型的软删除记录
    const results: any[] = [];

    for (const entityType of typesToQuery) {
      const model = entityModelMap[entityType];
      if (!model) {continue;}

      const items = await model.findMany({
        where: { deletedAt: { not: null } },
        select: entitySelectMap[entityType],
        orderBy: { deletedAt: 'desc' },
      });

      // 为每项添加实体类型和标题信息
      for (const item of items) {
        results.push({
          id: item.id,
          entityType,
          title: item[entityTitleField[entityType]] || item.name || item.title || '(无标题)',
          deletedAt: item.deletedAt,
          // 附带原始模型特有字段
          status: item.status || item.type || null,
          dueDate: item.dueDate || null,
        });
      }
    }

    // 按删除时间倒序排列
    results.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

    // 分页
    const total = results.length;
    const totalPages = Math.ceil(total / size);
    const paginatedData = results.slice((pageNum - 1) * size, pageNum * size);

    res.json({
      success: true,
      data: paginatedData,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取回收站列表失败' } });
  }
});

// POST /api/trash/:entityType/:id/restore - 恢复记录
router.post('/:entityType/:id/restore', async (req: Request, res: Response) => {
  try {
    const { entityType, id } = req.params;

    const model = entityModelMap[entityType as string];
    if (!model) {
      res.status(400).json({ success: false, error: { message: '无效的实体类型' } });
      return;
    }

    const record = await model.findFirst({
      where: { id, deletedAt: { not: null } },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '记录不存在或未被删除' } });
      return;
    }

    await model.update({
      where: { id },
      data: { deletedAt: null },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '恢复记录失败' } });
  }
});

// DELETE /api/trash/:entityType/:id/permanent - 永久删除
router.delete('/:entityType/:id/permanent', async (req: Request, res: Response) => {
  try {
    const { entityType, id } = req.params;

    const model = entityModelMap[entityType as string];
    if (!model) {
      res.status(400).json({ success: false, error: { message: '无效的实体类型' } });
      return;
    }

    const record = await model.findFirst({
      where: { id, deletedAt: { not: null } },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '记录不存在或未被删除' } });
      return;
    }

    await model.delete({ where: { id } });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '永久删除失败' } });
  }
});

export default router;