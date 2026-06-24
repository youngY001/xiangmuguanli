import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

/**
 * GET /api/project-templates
 * 获取所有模板列表（过滤 deletedAt）
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const templates = await prisma.projectTemplate.findMany({
      where: { deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: templates });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取模板列表失败' } });
  }
});

/**
 * POST /api/project-templates
 * 从现有项目创建模板（body: { projectId, name, description }）
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { projectId, name, description } = req.body;

    if (!projectId || !name) {
      res.status(400).json({ success: false, error: { message: '项目ID和模板名称为必填项' } });
      return;
    }

    // 验证项目是否存在
    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null },
    });

    if (!project) {
      res.status(404).json({ success: false, error: { message: '项目不存在' } });
      return;
    }

    // 读取项目的工作流、任务、里程碑、标签数据作为快照
    const [workflows, tasks, milestones, tags] = await Promise.all([
      prisma.workflow.findMany({
        where: { projectId },
        include: {
          states: true,
          transitions: true,
        },
      }),
      prisma.task.findMany({
        where: { projectId, deletedAt: null },
        select: {
          title: true,
          description: true,
          priority: true,
          status: true,
          estimatedHours: true,
          storyPoints: true,
        },
      }),
      prisma.milestone.findMany({
        where: { projectId, deletedAt: null },
        select: {
          name: true,
          status: true,
          dueDate: true,
        },
      }),
      prisma.tag.findMany({
        where: { projectId },
        select: {
          name: true,
          color: true,
        },
      }),
    ]);

    const config = {
      workflows: workflows.map((w) => ({
        name: w.name,
        entityType: w.entityType,
        isDefault: w.isDefault,
        states: w.states.map((s) => ({
          name: s.name,
          color: s.color,
          sortOrder: s.sortOrder,
        })),
        transitions: w.transitions.map((t) => ({
          fromStateName: w.states.find((s) => s.id === t.fromStateId)?.name,
          toStateName: w.states.find((s) => s.id === t.toStateId)?.name,
          name: t.name,
        })),
      })),
      tasks: tasks.map((t) => ({
        title: t.title,
        description: t.description,
        priority: t.priority,
        status: t.status,
        estimatedHours: t.estimatedHours,
        storyPoints: t.storyPoints,
      })),
      milestones: milestones.map((m) => ({
        name: m.name,
        status: m.status,
        dueDate: m.dueDate?.toISOString() || null,
      })),
      tags: tags.map((t) => ({
        name: t.name,
        color: t.color,
      })),
    };

    const template = await prisma.projectTemplate.create({
      data: {
        name,
        description: description || null,
        config,
        createdById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.status(201).json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建模板失败' } });
  }
});

/**
 * GET /api/project-templates/:id
 * 获取模板详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const template = await prisma.projectTemplate.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    if (!template) {
      res.status(404).json({ success: false, error: { message: '模板不存在' } });
      return;
    }

    res.json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取模板详情失败' } });
  }
});

/**
 * DELETE /api/project-templates/:id
 * 软删除模板
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const existing = await prisma.projectTemplate.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '模板不存在' } });
      return;
    }

    await prisma.projectTemplate.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除模板失败' } });
  }
});

export default router;