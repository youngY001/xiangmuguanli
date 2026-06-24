import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { ensureDefaultWorkflow } from '../utils/defaultWorkflow';
import { logAudit } from '../services/auditService';
import logger from '../config/logger';
import { invalidateProjectDashboardCache, invalidateOverviewCache } from './dashboard';

const router = Router();

router.use(authenticate);

/**
 * @swagger
 * /api/projects:
 *   get:
 *     summary: 获取项目列表
 *     tags: [Projects]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: 页码
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *         description: 每页数量
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: 搜索关键词
 *     responses:
 *       200:
 *         description: 项目列表
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '12', search = '', status = '' } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    const where: any = { deletedAt: null };

    // 非 admin 用户只能看到自己参与的项目
    if (req.user!.role !== 'admin') {
      where.members = { some: { userId: req.user!.id } };
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { description: { contains: search } },
      ];
    }

    if (status) {
      where.status = status;
    }

    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where,
        skip,
        take: size,
        orderBy: { updatedAt: 'desc' },
        include: {
          members: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
          _count: { select: { requirements: true, tasks: { where: { deletedAt: null } } } },
        },
      }),
      prisma.project.count({ where }),
    ]);

    // 批量查询已完成任务数（避免加载全部任务到内存）
    const projectIds = projects.map(p => p.id);
    const doneCounts = projectIds.length > 0
      ? await prisma.task.groupBy({
          by: ['projectId'],
          where: { projectId: { in: projectIds }, status: 'done', deletedAt: null } as any,
          _count: { id: true },
        })
      : [];
    const doneCountMap = new Map(doneCounts.map(c => [c.projectId, c._count.id]));

    const data = projects.map((p) => ({
      ...p,
      memberCount: p.members.length,
      requirementCount: p._count.requirements,
      taskCount: p._count.tasks,
      completedTaskCount: doneCountMap.get(p.id) || 0,
    }));

    res.json({
      success: true,
      data,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取项目列表失败' } });
  }
});

/**
 * @swagger
 * /api/projects:
 *   post:
 *     summary: 创建项目
 *     tags: [Projects]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *             properties:
 *               name:
 *                 type: string
 *                 description: 项目名称
 *               description:
 *                 type: string
 *                 description: 项目描述
 *               startDate:
 *                 type: string
 *                 format: date
 *               endDate:
 *                 type: string
 *                 format: date
 *     responses:
 *       201:
 *         description: 项目创建成功
 *       400:
 *         description: 参数错误
 */
router.post('/', authorize('create', 'Project'), async (req: Request, res: Response) => {
  try {
    const { name, description, startDate, endDate, templateId } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: { message: '项目名称为必填项' } });
      return;
    }

    let templateConfig: any = null;

    // 如果传入了 templateId，读取模板配置
    if (templateId) {
      const template = await prisma.projectTemplate.findFirst({
        where: { id: templateId, deletedAt: null },
      });

      if (!template) {
        res.status(404).json({ success: false, error: { message: '模板不存在' } });
        return;
      }

      templateConfig = template.config as any;
    }

    // 使用 transaction 创建项目及相关数据
    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          name,
          description,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          members: {
            create: { userId: req.user!.id, role: 'project_manager' },
          },
        },
        include: {
          members: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
        },
      });

      // 从模板创建工作流、任务、里程碑
      if (templateConfig) {
        // 1. 创建工作流
        if (templateConfig.workflows && Array.isArray(templateConfig.workflows)) {
          for (const wf of templateConfig.workflows) {
            const createdWf = await tx.workflow.create({
              data: {
                projectId: newProject.id,
                name: wf.name || '默认工作流',
                entityType: wf.entityType || 'task',
                isDefault: wf.isDefault || false,
                states: {
                  create: (wf.states || []).map((s: any, i: number) => ({
                    name: s.name,
                    color: s.color || '#8c8c8c',
                    sortOrder: s.sortOrder ?? i,
                  })),
                },
              },
              include: { states: true },
            });

            // 创建转换规则
            if (wf.transitions && Array.isArray(wf.transitions)) {
              const stateMap = new Map(createdWf.states.map((s) => [s.name, s.id]));
              const validTransitions = wf.transitions
                .filter((t: any) => stateMap.has(t.fromStateName) && stateMap.has(t.toStateName))
                .map((t: any) => ({
                  workflowId: createdWf.id,
                  fromStateId: stateMap.get(t.fromStateName)!,
                  toStateId: stateMap.get(t.toStateName)!,
                  name: t.name || null,
                }));

              if (validTransitions.length > 0) {
                await tx.workflowTransition.createMany({ data: validTransitions });
              }
            }
          }
        }

        // 2. 创建预置任务
        if (templateConfig.tasks && Array.isArray(templateConfig.tasks)) {
          for (const tm of templateConfig.tasks) {
            await tx.task.create({
              data: {
                projectId: newProject.id,
                title: tm.title,
                description: tm.description || null,
                priority: tm.priority || 'P2',
                status: tm.status || 'todo',
                estimatedHours: tm.estimatedHours || null,
                storyPoints: tm.storyPoints || null,
              },
            });
          }
        }

        // 3. 创建里程碑
        if (templateConfig.milestones && Array.isArray(templateConfig.milestones)) {
          for (const mm of templateConfig.milestones) {
            await tx.milestone.create({
              data: {
                projectId: newProject.id,
                name: mm.name,
                status: mm.status || 'pending',
                dueDate: mm.dueDate ? new Date(mm.dueDate) : null,
              },
            });
          }
        }

        // 4. 创建标签
        if (templateConfig.tags && Array.isArray(templateConfig.tags)) {
          for (const tm of templateConfig.tags) {
            await tx.tag.create({
              data: {
                projectId: newProject.id,
                name: tm.name,
                color: tm.color || '#1677ff',
              },
            });
          }
        }
      }

      return newProject;
    });

    res.status(201).json({ success: true, data: project });

    // 清除用户概览缓存
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'project',
      entityId: project.id,
      entityName: name,
      req,
    }).catch(() => {});

    // 异步创建默认工作流（如果没有从模板创建工作流）
    if (!templateConfig || !templateConfig.workflows?.length) {
      ensureDefaultWorkflow(project.id).catch((err) => {
        logger.error({ err, projectId: project.id }, '[Workflow] 默认工作流创建失败');
      });
    }
  } catch (error) {
    logger.error({ err: error }, '创建项目失败:');
    res.status(500).json({ success: false, error: { message: '创建项目失败' } });
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   get:
 *     summary: 获取项目详情
 *     tags: [Projects]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 项目ID
 *     responses:
 *       200:
 *         description: 项目详情
 *       404:
 *         description: 项目不存在
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        members: {
          include: { user: { select: { id: true, username: true, avatar: true, role: true } } },
        },
        _count: { select: { requirements: true, tasks: true, milestones: true, wikiPages: true } },
      },
    });

    if (!project) {
      res.status(404).json({ success: false, error: { message: '项目不存在' } });
      return;
    }

    const taskStats = await prisma.task.groupBy({
      by: ['status'],
      where: { projectId: req.params.id as string, deletedAt: null } as any,
      _count: { id: true },
    });

    const overdueTasks = await prisma.task.count({
      where: {
        projectId: req.params.id as string,
        deletedAt: null,
        status: { not: 'done' },
        endDate: { lt: new Date() },
      },
    });

    res.json({
      success: true,
      data: { ...project, taskStats, overdueTasks },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取项目详情失败' } });
  }
});

router.put('/:id', authorize('update', 'Project'), async (req: Request, res: Response) => {
  try {
    const { name, description, status, startDate, endDate } = req.body;

    const VALID_STATUSES = ['active', 'completed', 'on_hold', 'cancelled'];
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      res.status(400).json({ success: false, error: { message: `无效的项目状态: ${status}，有效值为: ${VALID_STATUSES.join(', ')}` } });
      return;
    }

    const project = await prisma.project.update({
      where: { id: req.params.id as string },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status }),
        ...(startDate !== undefined && { startDate: startDate ? new Date(startDate) : null }),
        ...(endDate !== undefined && { endDate: endDate ? new Date(endDate) : null }),
      },
    });

    res.json({ success: true, data: project });

    // 清除项目仪表盘 + 概览缓存
    invalidateProjectDashboardCache(req.params.id as string).catch(() => {});
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'project',
      entityId: req.params.id as string,
      entityName: project.name,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新项目失败' } });
  }
});

// 克隆项目
router.post('/:id/clone', authorize('create', 'Project'), async (req: Request, res: Response) => {
  try {
    const source = await prisma.project.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: { members: true },
    });

    if (!source) {
      res.status(404).json({ success: false, error: { message: '源项目不存在' } });
      return;
    }

    const cloned = await prisma.project.create({
      data: {
        name: `${source.name} (副本)`,
        description: source.description,
        status: 'active',
        startDate: source.startDate,
        endDate: source.endDate,
        members: {
          create: { userId: req.user!.id, role: 'project_manager' },
        },
      },
    });

    res.status(201).json({ success: true, data: cloned });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'project',
      entityId: cloned.id,
      entityName: cloned.name,
      projectId: cloned.id,
      changes: { clonedFrom: source.id, originalName: source.name },
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '克隆项目失败' } });
  }
});

router.delete('/:id', authorize('delete', 'Project'), async (req: Request, res: Response) => {
  try {
    const project = await prisma.project.findUnique({ where: { id: req.params.id as string }, select: { name: true } });
    await prisma.project.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });

    // 清除项目仪表盘 + 概览缓存
    invalidateProjectDashboardCache(req.params.id as string).catch(() => {});
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'project',
      entityId: req.params.id as string,
      entityName: project?.name,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除项目失败' } });
  }
});

router.post('/:id/members', authorize('manage', 'Project'), async (req: Request, res: Response) => {
  try {
    const { userId, role } = req.body;

    if (!userId) {
      res.status(400).json({ success: false, error: { message: '用户ID为必填项' } });
      return;
    }

    const member = await prisma.projectMember.create({
      data: {
        projectId: req.params.id as string,
        userId,
        role: role || 'developer',
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.status(201).json({ success: true, data: member });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '添加成员失败' } });
  }
});

router.delete('/:id/members/:userId', authorize('manage', 'Project'), async (req: Request, res: Response) => {
  try {
    await prisma.projectMember.deleteMany({
      where: {
        projectId: req.params.id as string,
        userId: req.params.userId as string,
      },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '移除成员失败' } });
  }
});

export default router;