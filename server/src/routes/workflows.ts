import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { ensureDefaultWorkflow } from '../utils/defaultWorkflow';

const router = Router();

router.use(authenticate);

// ============ 辅助函数 ============

/**
 * 校验工作流操作权限：仅 admin 和 project_manager
 */
function workflowAuthorize(req: Request, res: Response, next: () => void): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: { message: '请先登录' } });
    return;
  }
  if (req.user.role === 'admin' || req.user.role === 'project_manager') {
    next();
  } else {
    res.status(403).json({ success: false, error: { message: '您没有执行此操作的权限' } });
  }
}

// ============ 路由 ============

/**
 * GET /api/projects/:projectId/workflows?entityType=task
 * 获取项目的工作流列表
 */
router.get(
  '/projects/:projectId/workflows',
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params as { projectId: string };
      const entityType = (req.query.entityType as string) || 'task';

      // 确保默认工作流存在
      await ensureDefaultWorkflow(projectId);

      const workflows = await prisma.workflow.findMany({
        where: { projectId, entityType },
        include: {
          states: {
            orderBy: { sortOrder: 'asc' },
          },
          transitions: {
            include: {
              fromState: { select: { id: true, name: true, color: true } },
              toState: { select: { id: true, name: true, color: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      res.json({ success: true, data: workflows });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '获取工作流列表失败' } });
    }
  },
);

/**
 * POST /api/projects/:projectId/workflows
 * 创建新工作流（含 states 和 transitions）
 */
router.post(
  '/projects/:projectId/workflows',
  workflowAuthorize,
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params as { projectId: string };
      const { name, entityType = 'task', states, transitions } = req.body;

      if (!name) {
        res.status(400).json({ success: false, error: { message: '工作流名称为必填项' } });
        return;
      }

      if (!states || !Array.isArray(states) || states.length === 0) {
        res.status(400).json({ success: false, error: { message: '至少需要一个状态' } });
        return;
      }

      const workflow = await prisma.$transaction(async (tx) => {
        // 创建工作流和状态
        const created = await tx.workflow.create({
          data: {
            projectId,
            name,
            entityType,
            isDefault: false,
            states: {
              create: states.map((s: { name: string; color?: string }, index: number) => ({
                name: s.name,
                color: s.color || '#8c8c8c',
                sortOrder: index,
              })),
            },
          },
          include: { states: { orderBy: { sortOrder: 'asc' } } },
        });

        // 创建转换规则
        if (transitions && Array.isArray(transitions) && transitions.length > 0) {
          const stateMap = new Map(created.states.map((s) => [s.name, s.id]));

          const validTransitions = transitions
            .filter((t: { fromStateName: string; toStateName: string }) =>
              stateMap.has(t.fromStateName) && stateMap.has(t.toStateName),
            )
            .map((t: { fromStateName: string; toStateName: string; name?: string }) => ({
              workflowId: created.id,
              fromStateId: stateMap.get(t.fromStateName)!,
              toStateId: stateMap.get(t.toStateName)!,
              name: t.name || null,
            }));

          if (validTransitions.length > 0) {
            await tx.workflowTransition.createMany({ data: validTransitions });
          }
        }

        return created;
      });

      // 返回完整工作流数据
      const fullWorkflow = await prisma.workflow.findUnique({
        where: { id: workflow.id },
        include: {
          states: { orderBy: { sortOrder: 'asc' } },
          transitions: {
            include: {
              fromState: { select: { id: true, name: true, color: true } },
              toState: { select: { id: true, name: true, color: true } },
            },
          },
        },
      });

      res.status(201).json({ success: true, data: fullWorkflow });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '创建工作流失败' } });
    }
  },
);

/**
 * GET /api/workflows/:id
 * 获取工作流详情（含所有 states 和 transitions）
 */
router.get('/workflows/:id', async (req: Request, res: Response) => {
  try {
    const workflow = await prisma.workflow.findUnique({
      where: { id: req.params.id as string },
      include: {
        states: { orderBy: { sortOrder: 'asc' } },
        transitions: {
          include: {
            fromState: { select: { id: true, name: true, color: true } },
            toState: { select: { id: true, name: true, color: true } },
          },
        },
      },
    });

    if (!workflow) {
      res.status(404).json({ success: false, error: { message: '工作流不存在' } });
      return;
    }

    res.json({ success: true, data: workflow });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取工作流详情失败' } });
  }
});

/**
 * PUT /api/workflows/:id
 * 更新工作流（名称、状态列表、转换规则）
 * 注意：更新时会先删除旧的状态和转换，再重新创建
 */
router.put(
  '/workflows/:id',
  workflowAuthorize,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params as { id: string };
      const { name, states, transitions } = req.body;

      const existing = await prisma.workflow.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: { message: '工作流不存在' } });
        return;
      }

      await prisma.$transaction(async (tx) => {
        // 更新工作流名称
        if (name !== undefined) {
          await tx.workflow.update({ where: { id }, data: { name } });
        }

        // 如果提供了状态列表，则先删除旧数据再重建
        if (states && Array.isArray(states)) {
          // 删除旧的转换规则
          await tx.workflowTransition.deleteMany({ where: { workflowId: id } });
          // 删除旧的状态
          await tx.workflowState.deleteMany({ where: { workflowId: id } });

          // 创建新状态
          await tx.workflowState.createMany({
            data: states.map((s: { name: string; color?: string }, index: number) => ({
              workflowId: id,
              name: s.name,
              color: s.color || '#8c8c8c',
              sortOrder: index,
            })),
          });

          // 查询新创建的状态
          const newStates = await tx.workflowState.findMany({
            where: { workflowId: id },
            orderBy: { sortOrder: 'asc' },
          });

          // 重建转换规则
          if (transitions && Array.isArray(transitions) && transitions.length > 0) {
            const stateMap = new Map(newStates.map((s) => [s.name, s.id]));

            const validTransitions = transitions
              .filter((t: { fromStateName: string; toStateName: string }) =>
                stateMap.has(t.fromStateName) && stateMap.has(t.toStateName),
              )
              .map((t: { fromStateName: string; toStateName: string; name?: string }) => ({
                workflowId: id,
                fromStateId: stateMap.get(t.fromStateName)!,
                toStateId: stateMap.get(t.toStateName)!,
                name: t.name || null,
              }));

            if (validTransitions.length > 0) {
              await tx.workflowTransition.createMany({ data: validTransitions });
            }
          }
        } else if (transitions && Array.isArray(transitions)) {
          // 仅更新转换规则（不更新状态）
          await tx.workflowTransition.deleteMany({ where: { workflowId: id } });

          const currentStates = await tx.workflowState.findMany({
            where: { workflowId: id },
          });
          const stateMap = new Map(currentStates.map((s) => [s.name, s.id]));

          const validTransitions = transitions
            .filter((t: { fromStateName: string; toStateName: string }) =>
              stateMap.has(t.fromStateName) && stateMap.has(t.toStateName),
            )
            .map((t: { fromStateName: string; toStateName: string; name?: string }) => ({
              workflowId: id,
              fromStateId: stateMap.get(t.fromStateName)!,
              toStateId: stateMap.get(t.toStateName)!,
              name: t.name || null,
            }));

          if (validTransitions.length > 0) {
            await tx.workflowTransition.createMany({ data: validTransitions });
          }
        }
      });

      // 返回更新后的完整数据
      const updated = await prisma.workflow.findUnique({
        where: { id },
        include: {
          states: { orderBy: { sortOrder: 'asc' } },
          transitions: {
            include: {
              fromState: { select: { id: true, name: true, color: true } },
              toState: { select: { id: true, name: true, color: true } },
            },
          },
        },
      });

      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '更新工作流失败' } });
    }
  },
);

/**
 * DELETE /api/workflows/:id
 * 删除工作流（不允许删除默认工作流）
 */
router.delete(
  '/workflows/:id',
  workflowAuthorize,
  async (req: Request, res: Response) => {
    try {
      const { id } = req.params as { id: string };

      const workflow = await prisma.workflow.findUnique({ where: { id } });
      if (!workflow) {
        res.status(404).json({ success: false, error: { message: '工作流不存在' } });
        return;
      }

      if (workflow.isDefault) {
        res.status(400).json({ success: false, error: { message: '不能删除默认工作流' } });
        return;
      }

      // 检查是否有任务正在使用该工作流的状态
      const workflowStates = await prisma.workflowState.findMany({
        where: { workflowId: id },
        select: { name: true },
      });
      const stateNames = workflowStates.map((s) => s.name);
      if (stateNames.length > 0) {
        const taskCount = await prisma.task.count({
          where: {
            projectId: workflow.projectId,
            status: { in: stateNames },
            deletedAt: null,
          },
        });
        if (taskCount > 0) {
          res.status(400).json({
            success: false,
            error: { message: `有 ${taskCount} 个任务正在使用此工作流的状态，无法删除` },
          });
          return;
        }
      }

      await prisma.workflow.delete({ where: { id } });
      res.json({ success: true, data: null });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '删除工作流失败' } });
    }
  },
);

/**
 * GET /api/projects/:projectId/workflows/states
 * 获取项目可用状态列表（供前端下拉框使用）
 * 如果项目有工作流则返回状态，否则返回系统默认状态
 */
router.get(
  '/projects/:projectId/workflows/states',
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params as { projectId: string };
      const entityType = (req.query.entityType as string) || 'task';

      // 先确保默认工作流存在
      await ensureDefaultWorkflow(projectId);

      // 获取项目的默认工作流（或第一个工作流）
      const workflow = await prisma.workflow.findFirst({
        where: { projectId, entityType, isDefault: true },
        include: {
          states: { orderBy: { sortOrder: 'asc' } },
          transitions: {
            include: {
              fromState: { select: { id: true, name: true } },
              toState: { select: { id: true, name: true } },
            },
          },
        },
      });

      if (!workflow) {
        // 没有工作流时返回系统默认状态
        const defaultStates = Object.entries({
          todo: { label: '待办', color: '#8c8c8c' },
          in_progress: { label: '进行中', color: '#1677ff' },
          done: { label: '已完成', color: '#52c41a' },
          blocked: { label: '已阻塞', color: '#ff4d4f' },
        }).map(([key, config]) => ({
          name: key,
          label: config.label,
          color: config.color,
        }));

        res.json({ success: true, data: { states: defaultStates, transitions: [] } });
        return;
      }

      const states = workflow.states.map((s) => ({
        name: s.name,
        label: getStateLabel(s.name),
        color: s.color,
      }));

      const transitions = workflow.transitions.map((t) => ({
        fromStateName: t.fromState.name,
        toStateName: t.toState.name,
      }));

      res.json({ success: true, data: { workflowId: workflow.id, states, transitions } });
    } catch (error) {
      res.status(500).json({ success: false, error: { message: '获取项目状态失败' } });
    }
  },
);

/**
 * 根据状态名获取中文标签（fallback）
 */
function getStateLabel(name: string): string {
  const labelMap: Record<string, string> = {
    todo: '待办',
    in_progress: '进行中',
    done: '已完成',
    blocked: '已阻塞',
  };
  return labelMap[name] || name;
}

export default router;