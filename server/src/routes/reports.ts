import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import dayjs from 'dayjs';

const router = Router();
router.use(authenticate);

// GET /api/reports - 获取所有报告（支持按项目筛选）
router.get('/reports', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '50', type, projectId } = req.query as any;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const where: any = { deletedAt: null };
    if (projectId && projectId !== 'all') { where.projectId = projectId; }
    if (type) { where.type = type; }

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        skip: (pageNum - 1) * size,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          project: { select: { id: true, name: true } },
          template: { select: { name: true } },
        },
      }),
      prisma.report.count({ where }),
    ]);

    res.json({
      success: true,
      data: reports,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取报告列表失败' } });
  }
});

router.get('/projects/:projectId/reports', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '10', type } = req.query as any;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const where: any = { projectId: req.params.projectId as string, deletedAt: null };
    if (type) {where.type = type;}

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        skip: (pageNum - 1) * size,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          project: { select: { name: true } },
          template: { select: { name: true } },
        },
      }),
      prisma.report.count({ where }),
    ]);

    res.json({
      success: true,
      data: reports,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取报告列表失败' } });
  }
});

router.post('/projects/:projectId/reports', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const { title, type, templateId } = req.body;
    if (!title || !type) {
      res.status(400).json({ success: false, error: { message: '标题和类型为必填项' } });
      return;
    }

    const report = await prisma.report.create({
      data: {
        title,
        type,
        projectId: req.params.projectId as string,
        templateId: templateId || null,
      },
      include: {
        project: { select: { name: true } },
        template: { select: { name: true } },
      },
    });

    res.status(201).json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建报告失败' } });
  }
});

router.get('/reports/:id', async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        project: { select: { id: true, name: true } },
        template: { select: { id: true, name: true } },
      },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '报告不存在' } });
      return;
    }

    res.json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取报告详情失败' } });
  }
});

router.put('/reports/:id', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const { title, content, status, templateId } = req.body;
    const data: any = {};
    if (title !== undefined) {data.title = title;}
    if (content !== undefined) {data.content = content;}
    if (status !== undefined) {data.status = status;}
    if (templateId !== undefined) {data.templateId = templateId;}

    const report = await prisma.report.update({
      where: { id: req.params.id as string },
      data,
    });

    res.json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新报告失败' } });
  }
});

router.delete('/reports/:id', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    await prisma.report.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除报告失败' } });
  }
});

router.post('/reports/:id/generate', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: { project: true },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '报告不存在' } });
      return;
    }

    const now = dayjs();
    let startDate: Date;
    const endDate: Date = now.endOf('day').toDate();

    if (report.type === 'weekly') {
      startDate = now.startOf('week').toDate();
    } else {
      startDate = now.startOf('month').toDate();
    }

    const tasks = await prisma.task.findMany({
      where: {
        projectId: report.projectId,
        updatedAt: { gte: startDate, lte: endDate },
      },
      include: {
        assignees: { include: { user: { select: { id: true, username: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const completed = tasks.filter((t) => t.status === 'done');
    const overdue = tasks.filter(
      (t) => t.status !== 'done' && t.endDate && dayjs(t.endDate).isBefore(now)
    );
    const inProgress = tasks.filter((t) => t.status === 'in_progress');
    const totalTasks = tasks.length;
    const completionRate = totalTasks > 0 ? Math.round((completed.length / totalTasks) * 100) : 0;

    const content = JSON.stringify({
      generatedAt: now.toISOString(),
      period: {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
        type: report.type,
      },
      summary: {
        totalTasks,
        completedTasks: completed.length,
        overdueTasks: overdue.length,
        inProgressTasks: inProgress.length,
        completionRate,
      },
      completedTasks: completed.map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        assignees: t.assignees.map((a) => a.user.username),
      })),
      overdueTasks: overdue.map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        endDate: t.endDate,
        status: t.status,
      })),
      inProgressTasks: inProgress.map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        progress: t.progress,
      })),
    });

    const updated = await prisma.report.update({
      where: { id: req.params.id as string },
      data: { content, status: 'published' },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '生成报告失败' } });
  }
});

router.get('/reports/:id/export/pdf', async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: { project: { select: { id: true, name: true } } },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '报告不存在' } });
      return;
    }

    const contentData = report.content ? JSON.parse(report.content) : {};
    const tasks = await prisma.task.findMany({
      where: { projectId: report.projectId },
      include: {
        assignees: { include: { user: { select: { username: true } } } },
      },
    });

    res.json({
      success: true,
      data: {
        title: report.title,
        projectName: report.project.name,
        type: report.type,
        createdAt: report.createdAt,
        summary: contentData.summary || {},
        completedTasks: contentData.completedTasks || [],
        overdueTasks: contentData.overdueTasks || [],
        tasks,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '导出PDF失败' } });
  }
});

router.get('/reports/:id/export/excel', async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: { project: { select: { id: true, name: true } } },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '报告不存在' } });
      return;
    }

    const tasks = await prisma.task.findMany({
      where: { projectId: report.projectId },
      include: {
        assignees: { include: { user: { select: { username: true } } } },
        milestone: { select: { name: true } },
      },
    });

    res.json({
      success: true,
      data: {
        reportTitle: report.title,
        projectName: report.project.name,
        tasks: tasks.map((t) => ({
          标题: t.title,
          状态: t.status,
          优先级: t.priority,
          负责人: t.assignees.map((a) => a.user.username).join(','),
          开始日期: t.startDate,
          截止日期: t.endDate,
          进度: `${t.progress}%`,
          预估工时: t.estimatedHours,
          里程碑: t.milestone?.name || '',
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '导出Excel失败' } });
  }
});

// ============ 自定义报表 API ============

// POST /api/projects/:projectId/custom-reports — 创建自定义报表
router.post('/projects/:projectId/custom-reports', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const { title, config } = req.body;
    if (!title) {
      res.status(400).json({ success: false, error: { message: '标题为必填项' } });
      return;
    }
    if (!config || !config.dataSource) {
      res.status(400).json({ success: false, error: { message: '报表配置和数据源为必填项' } });
      return;
    }

    const report = await prisma.report.create({
      data: {
        title,
        type: 'custom',
        projectId: req.params.projectId as string,
        config: config as any,
      },
      include: {
        project: { select: { name: true } },
      },
    });

    res.status(201).json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建自定义报表失败' } });
  }
});

// GET /api/projects/:projectId/custom-reports — 获取自定义报表列表
router.get('/projects/:projectId/custom-reports', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '20' } = req.query as any;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const where: any = {
      projectId: req.params.projectId as string,
      type: 'custom',
      deletedAt: null,
    };

    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        skip: (pageNum - 1) * size,
        take: size,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          type: true,
          config: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          project: { select: { name: true } },
        },
      }),
      prisma.report.count({ where }),
    ]);

    res.json({
      success: true,
      data: reports,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取自定义报表列表失败' } });
  }
});

// GET /api/custom-reports/:id — 获取自定义报表详情
router.get('/custom-reports/:id', async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, type: 'custom', deletedAt: null },
      include: {
        project: { select: { id: true, name: true } },
      },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '自定义报表不存在' } });
      return;
    }

    res.json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取自定义报表详情失败' } });
  }
});

// POST /api/custom-reports/:id/execute — 执行自定义报表查询
router.post('/custom-reports/:id/execute', async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, type: 'custom', deletedAt: null },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '自定义报表不存在' } });
      return;
    }

    const config = report.config as any;
    if (!config?.dataSource) {
      res.status(400).json({ success: false, error: { message: '报表配置无效：缺少数据源' } });
      return;
    }

    const { dataSource, dimensions = [], metrics = [], filters = [] } = config;
    const projectId = report.projectId;

    // 根据数据源获取原始数据
    let rawData: any[] = [];

    if (dataSource === 'task') {
      const where: any = { projectId, deletedAt: null };
      // 应用筛选条件
      for (const f of filters) {
        if (f.field === 'status' && f.value) { where.status = f.value; }
        if (f.field === 'priority' && f.value) { where.priority = f.value; }
      }
      rawData = await prisma.task.findMany({
        where,
        include: {
          assignees: { include: { user: { select: { id: true, username: true } } } },
        },
      });
      rawData = rawData.map((t: any) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assignee: t.assignees.map((a: any) => a.user.username).join(', '),
        estimatedHours: t.estimatedHours || 0,
        actualHours: t.actualHours || 0,
        storyPoints: t.storyPoints || 0,
        progress: t.progress,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        startDate: t.startDate,
        endDate: t.endDate,
      }));
    } else if (dataSource === 'requirement') {
      const where: any = { projectId, deletedAt: null };
      for (const f of filters) {
        if (f.field === 'status' && f.value) { where.status = f.value; }
        if (f.field === 'priority' && f.value) { where.priority = f.value; }
      }
      rawData = await prisma.requirement.findMany({ where });
      rawData = rawData.map((r: any) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        priority: r.priority,
        storyPoints: r.storyPoints || 0,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));
    } else if (dataSource === 'defect') {
      const where: any = { projectId, deletedAt: null };
      for (const f of filters) {
        if (f.field === 'severity' && f.value) { where.severity = f.value; }
        if (f.field === 'status' && f.value) { where.status = f.value; }
      }
      rawData = await prisma.defect.findMany({
        where,
        include: {
          assignedTo: { select: { username: true } },
        },
      });
      rawData = rawData.map((d: any) => ({
        id: d.id,
        title: d.title,
        severity: d.severity,
        status: d.status,
        assignee: d.assignedTo?.username || '',
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      }));
    } else if (dataSource === 'timeEntry') {
      const where: any = {
        task: { projectId, deletedAt: null },
      };
      rawData = await prisma.timeEntry.findMany({
        where,
        include: {
          user: { select: { username: true } },
          task: { select: { title: true } },
        },
      });
      rawData = rawData.map((te: any) => ({
        id: te.id,
        user: te.user.username,
        date: te.date,
        hours: te.hours,
        taskTitle: te.task.title,
        status: te.status,
      }));
    }

    // 按维度分组并计算指标
    const grouped = new Map<string, any[]>();
    if (dimensions.length > 0) {
      for (const row of rawData) {
        const key = dimensions.map((d: string) => String(row[d] ?? '未指定')).join(' | ');
        if (!grouped.has(key)) { grouped.set(key, []); }
        grouped.get(key)!.push(row);
      }
    } else {
      grouped.set('全部', rawData);
    }

    const result = Array.from(grouped.entries()).map(([key, rows]) => {
      const item: Record<string, unknown> = { _key: key };
      for (const dim of dimensions) {
        item[dim] = rows[0]?.[dim] ?? '未指定';
      }
      for (const metric of metrics) {
        if (metric === 'count') {
          item['count'] = rows.length;
        } else if (metric === 'sum_estimatedHours') {
          item['sum_estimatedHours'] = rows.reduce((s: number, r: any) => s + (r.estimatedHours || 0), 0);
        } else if (metric === 'sum_actualHours') {
          item['sum_actualHours'] = rows.reduce((s: number, r: any) => s + (r.actualHours || 0), 0);
        } else if (metric === 'sum_storyPoints') {
          item['sum_storyPoints'] = rows.reduce((s: number, r: any) => s + (r.storyPoints || 0), 0);
        } else if (metric === 'sum_hours') {
          item['sum_hours'] = rows.reduce((s: number, r: any) => s + (r.hours || 0), 0);
        } else if (metric === 'avg_estimatedHours') {
          item['avg_estimatedHours'] = rows.length > 0
            ? Math.round(rows.reduce((s: number, r: any) => s + (r.estimatedHours || 0), 0) / rows.length * 10) / 10
            : 0;
        } else if (metric === 'avg_actualHours') {
          item['avg_actualHours'] = rows.length > 0
            ? Math.round(rows.reduce((s: number, r: any) => s + (r.actualHours || 0), 0) / rows.length * 10) / 10
            : 0;
        } else if (metric === 'avg_storyPoints') {
          item['avg_storyPoints'] = rows.length > 0
            ? Math.round(rows.reduce((s: number, r: any) => s + (r.storyPoints || 0), 0) / rows.length * 10) / 10
            : 0;
        }
      }
      return item;
    });

    res.json({ success: true, data: { rows: result, total: result.length, config } });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '执行自定义报表查询失败' } });
  }
});

// DELETE /api/custom-reports/:id — 删除自定义报表
router.delete('/custom-reports/:id', authorize('manage', 'Report'), async (req: Request, res: Response) => {
  try {
    const report = await prisma.report.findFirst({
      where: { id: req.params.id as string, type: 'custom', deletedAt: null },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: '自定义报表不存在' } });
      return;
    }

    await prisma.report.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除自定义报表失败' } });
  }
});

export default router;