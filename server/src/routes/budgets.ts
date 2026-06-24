import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import { logAudit } from '../utils/auditLogger';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// ─── 提取成本汇总为公共函数 ───
function calcCostSummary(entries: Array<{ category: string; amount: number; status?: string }>) {
  const approved = entries.filter((e) => e.status === 'approved' || !e.status);
  const labor = approved.filter((e) => e.category === 'labor').reduce((s, e) => s + e.amount, 0);
  const material = approved.filter((e) => e.category === 'material').reduce((s, e) => s + e.amount, 0);
  const other = approved.filter((e) => !['labor', 'material'].includes(e.category)).reduce((s, e) => s + e.amount, 0);
  const total = labor + material + other;
  return { labor, material, other, total };
}

// GET /api/projects/:projectId/budget - 获取项目预算（含分页成本条目）
router.get('/projects/:projectId/budget', async (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId);
    const { page = '1', pageSize = '50' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(200, Math.max(1, parseInt(pageSize) || 50));
    const skip = (pageNum - 1) * size;

    const budget = await prisma.budget.findFirst({ where: { projectId } });

    if (!budget) {
      res.json({
        success: true,
        data: {
          budget: null,
          totalBudget: 0, totalCost: 0, laborCost: 0, materialCost: 0, otherCost: 0,
          remaining: 0, percentage: 0,
          costEntries: [],
          pagination: { page: 1, pageSize: size, total: 0, totalPages: 0 },
        },
      });
      return;
    }

    // 汇总：一次查询所有未删除条目做统计
    const allEntries = await prisma.costEntry.findMany({
      where: { budgetId: budget.id, deletedAt: null },
      select: { category: true, amount: true, status: true },
    });
    const summary = calcCostSummary(allEntries);
    const remaining = budget.totalBudget - summary.total;
    const percentage = budget.totalBudget > 0 ? Math.round((summary.total / budget.totalBudget) * 100) : 0;

    // 分页查询
    const [entries, total] = await Promise.all([
      prisma.costEntry.findMany({
        where: { budgetId: budget.id, deletedAt: null },
        skip,
        take: size,
        orderBy: { date: 'desc' },
        include: {
          categoryRel: { select: { id: true, name: true, color: true } },
          createdBy: { select: { id: true, username: true, avatar: true } },
          timeEntry: {
            select: { id: true, hours: true, description: true, date: true, taskId: true },
          },
        },
      }),
      prisma.costEntry.count({ where: { budgetId: budget.id, deletedAt: null } }),
    ]);

    // 同时获取分类列表
    const categories = await prisma.budgetCategory.findMany({
      where: { budgetId: budget.id },
      orderBy: { sortOrder: 'asc' },
    });

    res.json({
      success: true,
      data: {
        budget,
        totalBudget: budget.totalBudget,
        totalCost: Math.round(summary.total * 100) / 100,
        laborCost: Math.round(summary.labor * 100) / 100,
        materialCost: Math.round(summary.material * 100) / 100,
        otherCost: Math.round(summary.other * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        percentage,
        costEntries: entries,
        categories,
        pagination: {
          page: pageNum,
          pageSize: size,
          total,
          totalPages: Math.ceil(total / size),
        },
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取预算失败:');
    res.status(500).json({ success: false, error: { message: '获取项目预算失败' } });
  }
});

// GET /api/projects/:projectId/cost-summary - 成本汇总
router.get('/projects/:projectId/cost-summary', async (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId);

    const budget = await prisma.budget.findFirst({
      where: { projectId },
      include: {
        costEntries: { where: { deletedAt: null }, select: { category: true, amount: true, status: true } },
      },
    });

    if (!budget) {
      res.json({ success: true, data: { totalBudget: 0, totalCost: 0, laborCost: 0, materialCost: 0, otherCost: 0, remaining: 0, percentage: 0 } });
      return;
    }

    const summary = calcCostSummary(budget.costEntries);
    const remaining = budget.totalBudget - summary.total;
    const percentage = budget.totalBudget > 0 ? Math.round((summary.total / budget.totalBudget) * 100) : 0;

    res.json({
      success: true,
      data: {
        totalBudget: budget.totalBudget,
        totalCost: Math.round(summary.total * 100) / 100,
        laborCost: Math.round(summary.labor * 100) / 100,
        materialCost: Math.round(summary.material * 100) / 100,
        otherCost: Math.round(summary.other * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        percentage,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取成本汇总失败:');
    res.status(500).json({ success: false, error: { message: '获取成本汇总失败' } });
  }
});

// POST /api/projects/:projectId/budget - 设置项目预算 (admin/pm)
router.post('/projects/:projectId/budget', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const projectId = String(req.params.projectId);
    const { totalBudget, laborRate, name, description } = req.body;

    if (totalBudget === undefined || totalBudget === null || totalBudget <= 0) {
      res.status(400).json({ success: false, error: { message: '总预算必须大于0' } });
      return;
    }

    // 检查项目是否存在
    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });

    if (!project) {
      res.status(404).json({ success: false, error: { message: '项目不存在' } });
      return;
    }

    // 检查是否已有预算（一个项目只允许一个预算）
    const existing = await prisma.budget.findFirst({ where: { projectId } });
    if (existing) {
      res.status(400).json({ success: false, error: { message: '该项目已设置预算，请使用更新接口' } });
      return;
    }

    const budget = await prisma.budget.create({
      data: {
        projectId,
        totalBudget,
        laborRate: laborRate || null,
        name: name || null,
        description: description || null,
      },
    });

    res.status(201).json({ success: true, data: budget });
    await logAudit(req, 'CREATE', 'budget', budget.id, { totalBudget: { old: null, new: totalBudget }, name: { old: null, new: name } });
  } catch (error) {
    logger.error({ err: error }, '设置预算失败:');
    res.status(500).json({ success: false, error: { message: '设置项目预算失败' } });
  }
});

// PUT /api/budgets/:id - 更新预算
router.put('/budgets/:id', async (req: Request, res: Response) => {
  try {
    const { totalBudget, laborRate, name, description } = req.body;

    const existing = await prisma.budget.findUnique({ where: { id: req.params.id as string } });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '预算不存在' } });
      return;
    }

    const data: Record<string, unknown> = {};
    if (totalBudget !== undefined) {
      data.totalBudget = totalBudget;
    }
    if (laborRate !== undefined) {
      data.laborRate = laborRate;
    }
    if (name !== undefined) {
      data.name = name;
    }
    if (description !== undefined) {
      data.description = description;
    }

    const budget = await prisma.budget.update({
      where: { id: req.params.id as string },
      data,
    });

    res.json({ success: true, data: budget });
    await logAudit(req, 'UPDATE', 'budget', budget.id, {
      totalBudget: { old: existing.totalBudget, new: data.totalBudget || existing.totalBudget },
      laborRate: { old: existing.laborRate, new: data.laborRate },
      name: { old: existing.name, new: data.name },
    });
  } catch (error) {
    logger.error({ err: error }, '更新预算失败:');
    res.status(500).json({ success: false, error: { message: '更新预算失败' } });
  }
});

// GET /api/budgets/:id/cost-entries - 获取成本条目列表（支持日期筛选）
router.get('/budgets/:id/cost-entries', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { startDate, endDate, category, page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    const where: Record<string, unknown> = { budgetId: id, deletedAt: null };

    if (category) {
      where.category = category;
    }

    if (startDate || endDate) {
      where.date = {};
      if (startDate) {
        (where.date as Record<string, Date>).gte = new Date(startDate);
      }
      if (endDate) {
        (where.date as Record<string, Date>).lte = new Date(endDate);
      }
    }

    const [entries, total] = await Promise.all([
      prisma.costEntry.findMany({
        where,
        skip,
        take: size,
        orderBy: { date: 'desc' },
        include: {
          createdBy: { select: { id: true, username: true, avatar: true } },
          timeEntry: {
            select: { id: true, hours: true, description: true, date: true, taskId: true },
          },
        },
      }),
      prisma.costEntry.count({ where }),
    ]);

    res.json({
      success: true,
      data: entries,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取成本条目失败:');
    res.status(500).json({ success: false, error: { message: '获取成本条目失败' } });
  }
});

// POST /api/budgets/:id/cost-entries - 添加成本条目 (admin/pm/developer)
router.post('/budgets/:id/cost-entries', requireRole('admin', 'pm', 'developer'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { category, description, amount, date } = req.body;

    if (!category || !['labor', 'material', 'other'].includes(category)) {
      res.status(400).json({ success: false, error: { message: '分类必须为 labor / material / other' } });
      return;
    }

    if (!description) {
      res.status(400).json({ success: false, error: { message: '描述为必填项' } });
      return;
    }

    if (amount === undefined || amount === null || amount < 0) {
      res.status(400).json({ success: false, error: { message: '金额必须大于等于0' } });
      return;
    }

    const budget = await prisma.budget.findUnique({ where: { id } });
    if (!budget) {
      res.status(404).json({ success: false, error: { message: '预算不存在' } });
      return;
    }

    const entry = await prisma.costEntry.create({
      data: {
        budgetId: id,
        category,
        description,
        amount,
        date: date ? new Date(date) : new Date(),
        createdById: req.user!.id,
        status: 'pending_approval',
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        timeEntry: {
          select: { id: true, hours: true, description: true, date: true, taskId: true },
        },
      },
    });

    res.status(201).json({ success: true, data: entry });
  } catch (error) {
    logger.error({ err: error }, '添加成本条目失败:');
    res.status(500).json({ success: false, error: { message: '添加成本条目失败' } });
  }
});

// PUT /api/cost-entries/:id - 更新成本条目
router.put('/cost-entries/:id', async (req: Request, res: Response) => {
  try {
    const entryId = String(req.params.id);
    const existing = await prisma.costEntry.findUnique({ where: { id: entryId } });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '成本条目不存在' } });
      return;
    }

    const { category, description, amount, date } = req.body;
    const data: Record<string, unknown> = {};
    if (category !== undefined) {
      data.category = category;
    }
    if (description !== undefined) {
      data.description = description;
    }
    if (amount !== undefined) {
      data.amount = amount;
    }
    if (date !== undefined) {
      data.date = new Date(date);
    }

    const entry = await prisma.costEntry.update({
      where: { id: entryId },
      data,
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        timeEntry: {
          select: { id: true, hours: true, description: true, date: true, taskId: true },
        },
      },
    });

    res.json({ success: true, data: entry });
  } catch (error) {
    logger.error({ err: error }, '更新成本条目失败:');
    res.status(500).json({ success: false, error: { message: '更新成本条目失败' } });
  }
});

// DELETE /api/cost-entries/:id - 软删除成本条目 (admin/pm)
router.delete('/cost-entries/:id', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const entryId = String(req.params.id);
    const existing = await prisma.costEntry.findUnique({ where: { id: entryId } });
    if (!existing || existing.deletedAt) {
      res.status(404).json({ success: false, error: { message: '成本条目不存在或已删除' } });
      return;
    }

    await prisma.costEntry.update({
      where: { id: entryId },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '删除成本条目失败:');
    res.status(500).json({ success: false, error: { message: '删除成本条目失败' } });
  }
});

// POST /api/cost-entries/:id/restore - 恢复软删除的成本条目 (admin/pm)
router.post('/cost-entries/:id/restore', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const entryId = String(req.params.id);
    const existing = await prisma.costEntry.findUnique({ where: { id: entryId } });
    if (!existing || !existing.deletedAt) {
      res.status(404).json({ success: false, error: { message: '未找到可恢复的删除记录' } });
      return;
    }

    const restored = await prisma.costEntry.update({
      where: { id: entryId },
      data: { deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        timeEntry: { select: { id: true, hours: true, description: true, date: true, taskId: true } },
      },
    });

    res.json({ success: true, data: restored });
  } catch (error) {
    logger.error({ err: error }, '恢复成本条目失败:');
    res.status(500).json({ success: false, error: { message: '恢复成本条目失败' } });
  }
});

// GET /api/budgets/:id/trend - 预算趋势（按月汇总，SQL聚合）
router.get('/budgets/:id/trend', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { months = '6' } = req.query as Record<string, string>;
    const monthsNum = Math.min(parseInt(months) || 6, 24);

    const budget = await prisma.budget.findUnique({ where: { id } });
    if (!budget) {
      res.status(404).json({ success: false, error: { message: '预算不存在' } });
      return;
    }

    const startDate = new Date();
    startDate.setFullYear(startDate.getFullYear(), startDate.getMonth() - monthsNum + 1, 1);
    startDate.setHours(0, 0, 0, 0);

    // SQL 层按月聚合，避免 JS 层遍历
    const monthlyRows = await prisma.$queryRawUnsafe<
      Array<{ month: string; labor: number; material: number; other: number; total: number }>
    >(
      `SELECT
        TO_CHAR(date, 'YYYY-MM') as month,
        COALESCE(SUM(CASE WHEN category='labor' THEN amount ELSE 0 END), 0) as labor,
        COALESCE(SUM(CASE WHEN category='material' THEN amount ELSE 0 END), 0) as material,
        COALESCE(SUM(CASE WHEN category='other' THEN amount ELSE 0 END), 0) as other,
        COALESCE(SUM(amount), 0) as total
      FROM "cost_entries"
      WHERE "budget_id" = $1 AND date >= $2 AND "deleted_at" IS NULL AND status = 'approved'
      GROUP BY TO_CHAR(date, 'YYYY-MM')
      ORDER BY month`,
      id,
      startDate
    );

    // 构建完整月份序列（填充无数据月份为0）
    const monthMap = new Map(monthlyRows.map((r) => [r.month, r]));

    let cumulativeTotal = 0;
    const trend: any[] = [];
    for (let i = 0; i < monthsNum; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const data = monthMap.get(key) || { labor: 0, material: 0, other: 0, total: 0 };
      cumulativeTotal += data.total;
      trend.push({
        month: key,
        labor: Math.round(data.labor * 100) / 100,
        material: Math.round(data.material * 100) / 100,
        other: Math.round(data.other * 100) / 100,
        total: Math.round(data.total * 100) / 100,
        cumulative: Math.round(cumulativeTotal * 100) / 100,
        budgetLine: budget.totalBudget,
      });
    }

    res.json({ success: true, data: { trend, totalBudget: budget.totalBudget } });
  } catch (error) {
    logger.error({ err: error }, '获取预算趋势失败:');
    res.status(500).json({ success: false, error: { message: '获取预算趋势失败' } });
  }
});

// POST /api/cost-entries/batch-delete - 批量软删除成本条目 (admin/pm)
router.post('/cost-entries/batch-delete', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ success: false, error: { message: '请提供要删除的条目ID列表' } });
      return;
    }
    if (ids.length > 200) {
      res.status(400).json({ success: false, error: { message: '单次批量删除不能超过200条' } });
      return;
    }

    const result = await prisma.costEntry.updateMany({
      where: { id: { in: ids }, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: { deletedCount: result.count } });
  } catch (error) {
    logger.error({ err: error }, '批量删除成本条目失败:');
    res.status(500).json({ success: false, error: { message: '批量删除失败' } });
  }
});

// POST /api/budgets/:id/import - 批量导入CSV成本条目
router.post('/budgets/:id/import', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { entries } = req.body;
    if (!Array.isArray(entries) || entries.length === 0) {
      res.status(400).json({ success: false, error: { message: '请提供要导入的条目数据' } });
      return;
    }
    if (entries.length > 500) {
      res.status(400).json({ success: false, error: { message: '单次导入不能超过500条' } });
      return;
    }

    const budget = await prisma.budget.findUnique({ where: { id } });
    if (!budget) {
      res.status(404).json({ success: false, error: { message: '预算不存在' } });
      return;
    }

    let imported = 0;
    const errors: string[] = [];

    await prisma.$transaction(async (tx) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (!entry.category || !['labor', 'material', 'other'].includes(entry.category)) {
          errors.push(`第${i + 1}行：分类无效`);
          continue;
        }
        if (!entry.description) {
          errors.push(`第${i + 1}行：描述为空`);
          continue;
        }
        if (entry.amount === undefined || entry.amount <= 0) {
          errors.push(`第${i + 1}行：金额必须大于0`);
          continue;
        }
        await tx.costEntry.create({
          data: {
            budgetId: id,
            category: entry.category,
            description: entry.description,
            amount: entry.amount,
            date: entry.date ? new Date(entry.date) : new Date(),
            createdById: req.user!.id,
            status: 'pending_approval',
          },
        });
        imported++;
      }
    });

    res.status(201).json({
      success: true,
      data: { imported, errors, total: entries.length },
    });
  } catch (error) {
    logger.error({ err: error }, '批量导入成本条目失败:');
    res.status(500).json({ success: false, error: { message: '批量导入失败' } });
  }
});

// GET /api/budgets/:id/export - 导出成本条目为CSV
router.get('/budgets/:id/export', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);

    const budget = await prisma.budget.findUnique({
      where: { id },
      include: {
        costEntries: {
          where: { deletedAt: null, status: 'approved' },
          orderBy: { date: 'desc' },
          include: {
            createdBy: { select: { username: true } },
          },
        },
      },
    });

    if (!budget) {
      res.status(404).json({ success: false, error: { message: '预算不存在' } });
      return;
    }

    const categoryLabels: Record<string, string> = { labor: '人力成本', material: '材料成本', other: '其他成本' };
    const header = '分类,描述,金额,日期,创建人';
    const rows = budget.costEntries.map((e) =>
      [
        categoryLabels[e.category] || e.category,
        `"${(e.description || '').replace(/"/g, '""')}"`,
        e.amount.toFixed(2),
        new Date(e.date).toISOString().split('T')[0],
        e.createdBy.username,
      ].join(',')
    );

    const csv = '\uFEFF' + [header, ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="budget-${id}-${new Date().toISOString().split('T')[0]}.csv"`);
    res.send(csv);
  } catch (error) {
    logger.error({ err: error }, '导出预算失败:');
    res.status(500).json({ success: false, error: { message: '导出预算数据失败' } });
  }
});

// GET /api/budgets/:id/audit-logs - 预算审计日志
router.get('/budgets/:id/audit-logs', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const logs = await prisma.auditLog.findMany({
      where: { entityType: 'budget', entityId: id },
      include: { user: { select: { id: true, username: true, avatar: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ success: true, data: logs });
  } catch (error) {
    logger.error({ err: error }, '获取审计日志失败:');
    res.status(500).json({ success: false, error: { message: '获取审计日志失败' } });
  }
});

// ─── BudgetCategory CRUD ───

// GET /api/budgets/:id/categories
router.get('/budgets/:id/categories', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const categories = await prisma.budgetCategory.findMany({
      where: { budgetId: id },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, data: categories });
  } catch (error) {
    logger.error({ err: error }, '获取分类失败:');
    res.status(500).json({ success: false, error: { message: '获取分类失败' } });
  }
});

// POST /api/budgets/:id/categories
router.post('/budgets/:id/categories', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { name, color, sortOrder } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ success: false, error: { message: '分类名称不能为空' } });
      return;
    }
    const existing = await prisma.budgetCategory.findUnique({
      where: { budgetId_name: { budgetId: id, name: name.trim() } },
    });
    if (existing) {
      res.status(400).json({ success: false, error: { message: '该分类名称已存在' } });
      return;
    }
    const cat = await prisma.budgetCategory.create({
      data: { budgetId: id, name: name.trim(), color: color || '#1677ff', sortOrder: sortOrder || 0 },
    });
    res.status(201).json({ success: true, data: cat });
  } catch (error) {
    logger.error({ err: error }, '创建分类失败:');
    res.status(500).json({ success: false, error: { message: '创建分类失败' } });
  }
});

// PUT /api/budgets/:bid/categories/:cid
router.put('/budgets/:bid/categories/:cid', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const { cid } = req.params;
    const { name, color, sortOrder } = req.body;
    const data: Record<string, unknown> = {};
    if (name !== undefined) {data.name = name;}
    if (color !== undefined) {data.color = color;}
    if (sortOrder !== undefined) {data.sortOrder = sortOrder;}
    const cat = await prisma.budgetCategory.update({ where: { id: String(cid) }, data });
    res.json({ success: true, data: cat });
  } catch (error) {
    logger.error({ err: error }, '更新分类失败:');
    res.status(500).json({ success: false, error: { message: '更新分类失败' } });
  }
});

// DELETE /api/budgets/:bid/categories/:cid
router.delete('/budgets/:bid/categories/:cid', requireRole('admin', 'pm'), async (req: Request, res: Response) => {
  try {
    const { cid } = req.params;
    await prisma.budgetCategory.delete({ where: { id: String(cid) } });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '删除分类失败:');
    res.status(500).json({ success: false, error: { message: '删除分类失败' } });
  }
});

export default router;