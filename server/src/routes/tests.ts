import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();
router.use(authenticate);

// ============ 测试计划 ============

// GET /api/projects/:projectId/test-plans - 测试计划列表
router.get('/projects/:projectId/test-plans', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where = { projectId };

    const [plans, total] = await Promise.all([
      prisma.testPlan.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          sprint: { select: { id: true, name: true } },
          createdBy: { select: { id: true, username: true } },
          _count: { select: { executions: true } },
        },
      }),
      prisma.testPlan.count({ where }),
    ]);

    res.json({
      success: true,
      data: plans,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取测试计划失败' } });
  }
});

// POST /api/projects/:projectId/test-plans - 创建测试计划
router.post('/projects/:projectId/test-plans', authorize('create', 'TestPlan', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const { name, description, sprintId, startDate, endDate } = req.body;
    if (!name) { res.status(400).json({ success: false, error: { message: '名称为必填项' } }); return; }

    const plan = await prisma.testPlan.create({
      data: {
        projectId: req.params.projectId as string,
        name, description: description || null,
        sprintId: sprintId || null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        createdById: req.user!.id,
      },
      include: { sprint: { select: { id: true, name: true } } },
    });
    res.status(201).json({ success: true, data: plan });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建测试计划失败' } });
  }
});

// PUT /api/test-plans/:id - 更新测试计划
router.put('/test-plans/:id', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { name, description, status, sprintId, startDate, endDate } = req.body;
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (status !== undefined) data.status = status;
    if (sprintId !== undefined) data.sprintId = sprintId;
    if (startDate !== undefined) data.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) data.endDate = endDate ? new Date(endDate) : null;

    const plan = await prisma.testPlan.update({ where: { id: req.params.id as string }, data });
    res.json({ success: true, data: plan });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新测试计划失败' } });
  }
});

// DELETE /api/test-plans/:id - 删除测试计划
router.delete('/test-plans/:id', authorize('delete', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    await prisma.testPlan.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除测试计划失败' } });
  }
});

// ============ 测试套件 ============

// GET /api/projects/:projectId/test-suites - 获取项目测试套件列表（含用例计数）
router.get('/projects/:projectId/test-suites', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;

    const suites = await prisma.testSuite.findMany({
      where: { projectId },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: { select: { testCases: true } },
      },
    });

    res.json({ success: true, data: suites });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取测试套件失败' } });
  }
});

// POST /api/projects/:projectId/test-suites - 创建测试套件
router.post('/projects/:projectId/test-suites', authorize('create', 'TestPlan', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const { name, description, sortOrder } = req.body;
    if (!name) { res.status(400).json({ success: false, error: { message: '名称为必填项' } }); return; }

    const suite = await prisma.testSuite.create({
      data: {
        projectId: req.params.projectId as string,
        name,
        description: description || null,
        sortOrder: sortOrder ?? 0,
      },
      include: { _count: { select: { testCases: true } } },
    });
    res.status(201).json({ success: true, data: suite });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建测试套件失败' } });
  }
});

// PUT /api/test-suites/:id - 更新测试套件
router.put('/test-suites/:id', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { name, description, sortOrder } = req.body;
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (sortOrder !== undefined) data.sortOrder = sortOrder;

    const suite = await prisma.testSuite.update({
      where: { id: req.params.id as string },
      data,
      include: { _count: { select: { testCases: true } } },
    });
    res.json({ success: true, data: suite });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新测试套件失败' } });
  }
});

// DELETE /api/test-suites/:id - 删除测试套件
router.delete('/test-suites/:id', authorize('delete', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    await prisma.testSuite.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除测试套件失败' } });
  }
});

// PATCH /api/test-suites/reorder - 批量更新套件排序
router.patch('/test-suites/reorder', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const { items } = req.body as { items: { id: string; sortOrder: number }[] };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, error: { message: '排序数据无效' } });
      return;
    }

    await prisma.$transaction(
      items.map((item) =>
        prisma.testSuite.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新套件排序失败' } });
  }
});

// ============ 测试用例 ============

// GET /api/test-plans/:planId/test-cases - 获取测试计划下的用例
router.get('/test-plans/:planId/test-cases', async (req: Request, res: Response) => {
  try {
    const planId = req.params.planId as string;
    const { page = '1', pageSize = '20' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where = { testPlanId: planId };

    const [cases, total] = await Promise.all([
      prisma.testCase.findMany({
        where,
        skip,
        take: size,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          requirement: { select: { id: true, title: true } },
          createdBy: { select: { id: true, username: true } },
          defect: { select: { id: true, title: true, severity: true, status: true } },
          testSuite: { select: { id: true, name: true } },
          _count: { select: { executions: true } },
        },
      }),
      prisma.testCase.count({ where }),
    ]);

    res.json({
      success: true,
      data: cases,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取测试用例失败' } });
  }
});

// GET /api/projects/:projectId/test-cases - 获取项目下所有用例（支持套件筛选）
router.get('/projects/:projectId/test-cases', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { page = '1', pageSize = '20', testSuiteId, status, priority, defectId } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = { projectId };
    if (testSuiteId !== undefined) where.testSuiteId = testSuiteId || null;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (defectId !== undefined) where.defectId = defectId || null;

    const [cases, total] = await Promise.all([
      prisma.testCase.findMany({
        where,
        skip,
        take: size,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          requirement: { select: { id: true, title: true } },
          createdBy: { select: { id: true, username: true } },
          defect: { select: { id: true, title: true, severity: true, status: true } },
          testSuite: { select: { id: true, name: true } },
          _count: { select: { executions: true } },
        },
      }),
      prisma.testCase.count({ where }),
    ]);

    res.json({
      success: true,
      data: cases,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取测试用例失败' } });
  }
});

// POST /api/test-plans/:planId/test-cases - 创建测试用例
router.post('/test-plans/:planId/test-cases', authorize('create', 'TestPlan', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const { title, description, steps, expectedResult, type, priority, requirementId, taskId, defectId, testSuiteId, sortOrder } = req.body;
    if (!title) { res.status(400).json({ success: false, error: { message: '标题为必填项' } }); return; }

    // 获取测试计划的项目ID
    const plan = await prisma.testPlan.findUnique({ where: { id: req.params.planId as string }, select: { projectId: true } });
    if (!plan) { res.status(404).json({ success: false, error: { message: '测试计划不存在' } }); return; }

    const tc = await prisma.testCase.create({
      data: {
        projectId: plan.projectId, testPlanId: req.params.planId as string,
        title, description: description || null,
        steps: steps || null, expectedResult: expectedResult || null,
        type: type || 'functional', priority: priority || 'medium',
        requirementId: requirementId || null, taskId: taskId || null,
        defectId: defectId || null, testSuiteId: testSuiteId || null,
        sortOrder: sortOrder ?? 0,
        createdById: req.user!.id,
      },
      include: {
        requirement: { select: { id: true, title: true } },
        defect: { select: { id: true, title: true, severity: true, status: true } },
        testSuite: { select: { id: true, name: true } },
      },
    });
    res.status(201).json({ success: true, data: tc });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建测试用例失败' } });
  }
});

// PUT /api/test-cases/:id - 更新测试用例
router.put('/test-cases/:id', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const data: any = {};
    const { title, description, steps, expectedResult, type, priority, status, requirementId, defectId, testSuiteId, sortOrder } = req.body;
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (steps !== undefined) data.steps = steps;
    if (expectedResult !== undefined) data.expectedResult = expectedResult;
    if (type !== undefined) data.type = type;
    if (priority !== undefined) data.priority = priority;
    if (status !== undefined) data.status = status;
    if (requirementId !== undefined) data.requirementId = requirementId || null;
    if (defectId !== undefined) data.defectId = defectId || null;
    if (testSuiteId !== undefined) data.testSuiteId = testSuiteId || null;
    if (sortOrder !== undefined) data.sortOrder = sortOrder;

    const tc = await prisma.testCase.update({
      where: { id: req.params.id as string },
      data,
      include: {
        requirement: { select: { id: true, title: true } },
        defect: { select: { id: true, title: true, severity: true, status: true } },
        testSuite: { select: { id: true, name: true } },
      },
    });
    res.json({ success: true, data: tc });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新测试用例失败' } });
  }
});

// DELETE /api/test-cases/:id - 删除测试用例
router.delete('/test-cases/:id', authorize('delete', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    await prisma.testCase.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除测试用例失败' } });
  }
});

// PATCH /api/test-cases/batch-execute - 批量执行测试用例
router.patch('/test-cases/batch-execute', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const { items, testPlanId } = req.body as {
      items: { testCaseId: string; status: string; actualResult?: string; notes?: string }[];
      testPlanId: string;
    };

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, error: { message: '批量执行数据无效' } });
      return;
    }
    if (!testPlanId) {
      res.status(400).json({ success: false, error: { message: '测试计划ID为必填项' } });
      return;
    }

    // 用例状态映射
    const caseStatusMap: Record<string, string> = {
      passed: 'passed', failed: 'failed', blocked: 'failed', skipped: 'skipped',
    };

    await prisma.$transaction([
      // 创建执行记录
      ...items.map((item) =>
        prisma.testExecution.create({
          data: {
            testCaseId: item.testCaseId,
            testPlanId,
            status: item.status,
            actualResult: item.actualResult || null,
            notes: item.notes || null,
            executedById: req.user!.id,
            executedAt: new Date(),
          },
        })
      ),
      // 更新用例状态
      ...items.map((item) =>
        prisma.testCase.update({
          where: { id: item.testCaseId },
          data: { status: caseStatusMap[item.status] || 'running' },
        })
      ),
    ]);

    res.json({ success: true, data: { executedCount: items.length } });
  } catch {
    res.status(500).json({ success: false, error: { message: '批量执行测试用例失败' } });
  }
});

// PATCH /api/test-cases/batch-update - 批量更新用例状态/优先级/套件
router.patch('/test-cases/batch-update', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const { ids, status, priority, testSuiteId } = req.body as {
      ids: string[];
      status?: string;
      priority?: string;
      testSuiteId?: string;
    };

    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ success: false, error: { message: '用例ID列表无效' } });
      return;
    }

    const data: any = {};
    if (status !== undefined) data.status = status;
    if (priority !== undefined) data.priority = priority;
    if (testSuiteId !== undefined) data.testSuiteId = testSuiteId || null;

    if (Object.keys(data).length === 0) {
      res.status(400).json({ success: false, error: { message: '至少提供一个更新字段' } });
      return;
    }

    const result = await prisma.testCase.updateMany({
      where: { id: { in: ids } },
      data,
    });

    res.json({ success: true, data: { updatedCount: result.count } });
  } catch {
    res.status(500).json({ success: false, error: { message: '批量更新测试用例失败' } });
  }
});

// PATCH /api/test-cases/reorder - 批量更新用例排序
router.patch('/test-cases/reorder', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const { items } = req.body as { items: { id: string; sortOrder: number }[] };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ success: false, error: { message: '排序数据无效' } });
      return;
    }

    await prisma.$transaction(
      items.map((item) =>
        prisma.testCase.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新用例排序失败' } });
  }
});

// ============ 测试执行 ============

// POST /api/test-executions - 记录测试执行结果
router.post('/test-executions', authorize('update', 'TestPlan'), async (req: Request, res: Response) => {
  try {
    const { testCaseId, testPlanId, status, actualResult, notes } = req.body;
    if (!testCaseId || !testPlanId || !status) {
      res.status(400).json({ success: false, error: { message: '测试用例、计划、状态为必填项' } });
      return;
    }

    // 同时更新测试用例状态
    const execution = await prisma.testExecution.create({
      data: {
        testCaseId, testPlanId,
        status, actualResult: actualResult || null,
        notes: notes || null, executedById: req.user!.id,
        executedAt: new Date(),
      },
    });

    // 自动同步测试用例状态
    const caseStatusMap: Record<string, string> = {
      passed: 'passed', failed: 'failed', blocked: 'failed', skipped: 'skipped',
    };
    const newCaseStatus = caseStatusMap[status] || 'running';
    await prisma.testCase.update({
      where: { id: testCaseId },
      data: { status: newCaseStatus },
    });

    res.status(201).json({ success: true, data: execution });
  } catch {
    res.status(500).json({ success: false, error: { message: '记录执行结果失败' } });
  }
});

// GET /api/test-plans/:planId/executions - 获取测试计划执行结果
router.get('/test-plans/:planId/executions', async (req: Request, res: Response) => {
  try {
    const executions = await prisma.testExecution.findMany({
      where: { testPlanId: req.params.planId as string },
      orderBy: { executedAt: 'desc' },
      include: {
        testCase: { select: { id: true, title: true, type: true, priority: true } },
        executedBy: { select: { id: true, username: true } },
      },
      take: 200,
    });
    res.json({ success: true, data: executions });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取执行记录失败' } });
  }
});

// GET /api/test-plans/:planId/stats - 测试计划统计（增强版）
router.get('/test-plans/:planId/stats', async (req: Request, res: Response) => {
  try {
    const planId = req.params.planId as string;

    // 基础统计
    const [totalCases, execCounts] = await Promise.all([
      prisma.testCase.count({ where: { testPlanId: planId } }),
      prisma.testExecution.groupBy({ by: ['status'], where: { testPlanId: planId }, _count: { _all: true } }),
    ]);

    // 已执行的唯一用例数
    const executedUnique = await prisma.testExecution.groupBy({
      by: ['testCaseId'], where: { testPlanId: planId },
    });

    const statusCounts: Record<string, number> = {};
    execCounts.forEach((e) => { statusCounts[e.status] = e._count._all; });

    // 按套件分组统计
    const suiteStats = await prisma.testCase.groupBy({
      by: ['testSuiteId'],
      where: { testPlanId: planId },
      _count: { _all: true },
    });

    // 获取套件名称
    const suiteIds = suiteStats.map((s) => s.testSuiteId).filter(Boolean) as string[];
    const suites = await prisma.testSuite.findMany({
      where: { id: { in: suiteIds } },
      select: { id: true, name: true },
    });
    const suiteNameMap = new Map(suites.map((s) => [s.id, s.name]));

    const bySuite: Record<string, { name: string; count: number }> = {};
    suiteStats.forEach((s) => {
      const key = s.testSuiteId || '__unassigned__';
      bySuite[key] = {
        name: s.testSuiteId ? (suiteNameMap.get(s.testSuiteId) || '未知套件') : '未分配套件',
        count: s._count._all,
      };
    });

    // 按缺陷关联状态统计
    const [withDefect, withoutDefect] = await Promise.all([
      prisma.testCase.count({ where: { testPlanId: planId, defectId: { not: null } } }),
      prisma.testCase.count({ where: { testPlanId: planId, defectId: null } }),
    ]);

    // 用例状态分布
    const caseStatusStats = await prisma.testCase.groupBy({
      by: ['status'],
      where: { testPlanId: planId },
      _count: { _all: true },
    });
    const caseStatusCounts: Record<string, number> = {};
    caseStatusStats.forEach((s) => { caseStatusCounts[s.status] = s._count._all; });

    res.json({
      success: true,
      data: {
        totalCases,
        executedCases: executedUnique.length,
        byStatus: statusCounts,
        byCaseStatus: caseStatusCounts,
        passRate: executedUnique.length > 0
          ? Math.round((statusCounts.passed || 0) / executedUnique.length * 100)
          : 0,
        bySuite,
        defectAssociation: {
          withDefect,
          withoutDefect,
        },
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取测试统计失败' } });
  }
});

export default router;
