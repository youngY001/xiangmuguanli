import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { pushToUser, pushToUsers, pushNotification } from '../services/socketService';
import { extractMentions } from '../utils/mentionParser';
import { ensureDefaultWorkflow, DEFAULT_STATUSES } from '../utils/defaultWorkflow';
import { shouldPushNotification, shouldPushNotificationBatch } from '../services/notificationPreferenceService';
import logger from '../config/logger';
import { logAudit } from '../services/auditService';
import { sendEmailToUser, shouldSendEmail } from '../services/emailService';
import { triggerAutomationRules, triggerOnTaskAssigned } from './automationRules';
import { executeAutomationRules } from '../services/automationEngine';
import { pushTaskEventToIntegrations } from '../services/integrationPushService';
import { invalidateProjectDashboardCache, invalidateOverviewCache } from './dashboard';

/**
 * 校验任务状态转换是否合法
 * 1. 如果项目有自定义工作流，检查是否有从当前状态到新状态的转换
 * 2. 如果项目没有自定义工作流，使用系统默认状态（向后兼容）
 */
async function validateStatusTransition(
  projectId: string,
  currentStatus: string,
  newStatus: string,
): Promise<string | null> {
  // 确保默认工作流存在
  await ensureDefaultWorkflow(projectId);

  // 查找项目的默认任务工作流
  const workflow = await prisma.workflow.findFirst({
    where: { projectId, entityType: 'task', isDefault: true },
    include: {
      states: true,
      transitions: {
        include: {
          fromState: { select: { name: true } },
          toState: { select: { name: true } },
        },
      },
    },
  });

  if (!workflow) {
    // 没有工作流时，回退到系统默认状态白名单
    const validStatuses = Object.keys(DEFAULT_STATUSES);
    if (!validStatuses.includes(newStatus)) {
      return `无效的状态: "${newStatus}"`;
    }
    return null; // 通过
  }

  // 检查新状态是否在工作流定义中
  const targetState = workflow.states.find((s) => s.name === newStatus);
  if (!targetState) {
    const stateNames = workflow.states.map((s) => s.name).join(', ');
    return `状态 "${newStatus}" 不在工作流定义中。可用状态: ${stateNames}`;
  }

  // 查找从当前状态到新状态的转换规则
  if (currentStatus === newStatus) {
    return null; // 相同状态无需转换校验
  }

  const hasTransition = workflow.transitions.some(
    (t) => t.fromState.name === currentStatus && t.toState.name === newStatus,
  );

  if (!hasTransition) {
    const allowedTransitions = workflow.transitions
      .filter((t) => t.fromState.name === currentStatus)
      .map((t) => t.toState.name);

    if (allowedTransitions.length === 0) {
      return `从 "${currentStatus}" 不能转换到 "${newStatus}"。当前状态没有允许的转换`;
    }
    return `从 "${currentStatus}" 不能直接转换到 "${newStatus}"。允许的转换: ${allowedTransitions.join(', ')}`;
  }

  return null;
}

const router = Router();

router.use(authenticate);

/**
 * 循环依赖检测：从 targetTask 出发，BFS 检查是否能到达 sourceTask
 * 如果能到达，说明添加 sourceTask → targetTask 的依赖会形成环
 */
async function detectCycle(prisma: any, sourceTaskId: string, targetTaskId: string): Promise<boolean> {
  const visited = new Set<string>();
  const queue = [targetTaskId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    if (currentId === sourceTaskId) return true; // 发现环
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    // 查找 currentId 的所有后置依赖（即 currentId 作为 source 的依赖）
    const deps = await prisma.taskDependency.findMany({
      where: { sourceTaskId: currentId },
      select: { targetTaskId: true },
    });

    for (const dep of deps) {
      if (!visited.has(dep.targetTaskId)) {
        queue.push(dep.targetTaskId);
      }
    }
  }

  return false;
}

/**
 * 获取任务的所有前置依赖中未完成的任务
 */
async function getUnfinishedDependencies(prisma: any, taskId: string): Promise<Array<{ id: string; title: string; status: string }>> {
  const deps = await prisma.taskDependency.findMany({
    where: { sourceTaskId: taskId },
    include: {
      targetTask: {
        select: { id: true, title: true, status: true },
      },
    },
  });

  return deps
    .filter((d: any) => d.targetTask.status !== 'done' && d.targetTask.status !== '已完成')
    .map((d: any) => ({
      id: d.targetTask.id,
      title: d.targetTask.title,
      status: d.targetTask.status,
    }));
}

/**
 * @swagger
 * /api/projects/{projectId}/tasks:
 *   get:
 *     summary: 获取项目任务列表
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *         description: 项目ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *         description: 状态筛选
 *       - in: query
 *         name: priority
 *         schema:
 *           type: string
 *         description: 优先级筛选
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: pageSize
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: 任务列表
 */
// GET /api/projects/:projectId/tasks - 获取项目任务列表
router.get('/projects/:projectId/tasks', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const { page = '1', pageSize = '20', status, priority } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    const where: any = { projectId, deletedAt: null };

    if (status) {
      where.status = status;
    }

    if (priority) {
      where.priority = priority;
    }

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          assignees: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
          children: {
            select: { id: true, title: true, status: true, priority: true },
          },
          tags: { include: { tag: true } },
          _count: { select: { comments: true } },
        },
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      success: true,
      data: tasks,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取任务列表失败' } });
  }
});

/**
 * @swagger
 * /api/projects/{projectId}/tasks:
 *   post:
 *     summary: 创建任务
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               priority:
 *                 type: string
 *               startDate:
 *                 type: string
 *               endDate:
 *                 type: string
 *               assigneeIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: 任务创建成功
 */
// POST /api/projects/:projectId/tasks - 创建任务
router.post('/projects/:projectId/tasks', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const {
      title,
      description,
      priority,
      startDate,
      endDate,
      estimatedHours,
      parentId,
      requirementId,
      milestoneId,
      sprintId,
      assigneeIds,
      storyPoints,
      isKeyTask,
      schemeId,
      taskGoal,
      helpers,
      acceptanceStandard,
      acceptanceDate,
      taskRemark,
    } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '任务标题为必填项' } });
      return;
    }

    const validPriorities = ['P0', 'P1', 'P2', 'P3', 'P4', 'critical', 'high', 'medium', 'low'];
    if (priority && !validPriorities.includes(priority)) {
      res.status(400).json({ success: false, error: { message: '无效的优先级值' } });
      return;
    }
    if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
      res.status(400).json({ success: false, error: { message: '结束日期不能早于开始日期' } });
      return;
    }
    if (estimatedHours !== undefined && estimatedHours < 0) {
      res.status(400).json({ success: false, error: { message: '预估工时不能为负数' } });
      return;
    }

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.task.create({
        data: {
          projectId: projectId as string,
          title,
          description: description || null,
          priority: priority || 'P2',
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          estimatedHours: estimatedHours || null,
          parentId: parentId || null,
          requirementId: requirementId || null,
          milestoneId: milestoneId || null,
          sprintId: sprintId || null,
          storyPoints: storyPoints || null,
          isKeyTask: isKeyTask || false,
          schemeId: schemeId || null,
          taskGoal: taskGoal || null,
          helpers: helpers || undefined,
          acceptanceStandard: acceptanceStandard || null,
          acceptanceDate: acceptanceDate ? new Date(acceptanceDate) : null,
          taskRemark: taskRemark || null,
        },
      });

      if (assigneeIds && Array.isArray(assigneeIds) && assigneeIds.length > 0) {
        await tx.taskAssignee.createMany({
          data: assigneeIds.map((userId: string) => ({
            taskId: created.id,
            userId,
          })),
        });
      }

      return created;
    });

    const fullTask = await prisma.task.findUnique({
      where: { id: task.id },
      include: {
        assignees: {
          include: { user: { select: { id: true, username: true, avatar: true } } },
        },
        children: {
          select: { id: true, title: true, status: true, priority: true },
        },
        _count: { select: { comments: true } },
      },
    });

    res.status(201).json({ success: true, data: fullTask });

    // 清除仪表盘缓存
    invalidateProjectDashboardCache(projectId as string).catch(() => {});
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // WebSocket 推送：通知指派人新任务已分配 + @提及处理
    try {
      // 处理 @提及
      const mentionedIds = extractMentions(description || '');
      const notifyIds = mentionedIds.filter((id) => id !== req.user!.id);
      
      if (assigneeIds && Array.isArray(assigneeIds) && assigneeIds.length > 0) {
        // 排除已被提及的用户
        const assigneeOnlyIds = assigneeIds.filter((uid: string) => !notifyIds.includes(uid));

        if (assigneeOnlyIds.length > 0) {
          // 批量检查通知偏好（1 次 DB 查询替代 N 次）
          const assigneePrefs = await shouldPushNotificationBatch(assigneeOnlyIds, 'task_assigned');

          // 批量创建通知
          await prisma.notification.createMany({
            data: assigneeOnlyIds.map((userId) => ({
              userId,
              title: '新任务分配',
              content: `您被分配了新任务: ${title}`,
              type: 'task_assigned',
              link: `/projects/${projectId}`,
            })),
          });

          // 获取刚创建的通知 ID（用于推送）
          const notifications = await prisma.notification.findMany({
            where: {
              userId: { in: assigneeOnlyIds },
              type: 'task_assigned',
              link: `/projects/${projectId}`,
            },
            orderBy: { createdAt: 'desc' },
            take: assigneeOnlyIds.length,
          });
          const notifByUser = Object.fromEntries(notifications.map((n) => [n.userId, n]));

          // 推送 + 邮件（仅对允许的用户）
          for (const userId of assigneeOnlyIds) {
            const notif = notifByUser[userId];
            if (notif && assigneePrefs[userId]) {
              pushNotification(userId, {
                id: notif.id,
                title: notif.title,
                content: notif.content,
                type: notif.type,
                link: notif.link || undefined,
              });
            }
            // 邮件通知（异步）
            shouldSendEmail(userId, 'emailTaskAssigned').then((sendEmail) => {
              if (sendEmail) {
                sendEmailToUser(userId, `[任务分配] ${title}`, getTaskAssignedEmailHtml(title, projectId as string));
              }
            });
          }
        }

        // 推送实时事件到所有指派人（仅推送 real-time event，不做偏好检查）
        pushToUsers(assigneeIds, 'task:assigned', {
          taskId: task.id,
          title,
          projectId,
        });
      }

      // 为被 @提及 的用户批量创建通知
      if (notifyIds.length > 0) {
        const mentionPrefs = await shouldPushNotificationBatch(notifyIds, 'mention');

        await prisma.notification.createMany({
          data: notifyIds.map((userId) => ({
            userId,
            title: '提及通知',
            content: `您在任务 "${title}" 中被提起了`,
            type: 'mention',
            link: `/projects/${projectId}`,
          })),
        });

        const mentionNotifs = await prisma.notification.findMany({
          where: {
            userId: { in: notifyIds },
            type: 'mention',
            link: `/projects/${projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: notifyIds.length,
        });
        const mentionNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

        for (const userId of notifyIds) {
          const notif = mentionNotifByUser[userId];
          if (notif && mentionPrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 任务创建推送失败:');
    }

    // 自动化规则：任务分配触发（异步）
    if (assigneeIds && assigneeIds.length > 0) {
      triggerOnTaskAssigned(task.id, projectId as string).catch(() => {});
    }

    executeAutomationRules({
      event: 'task_created',
      entityType: 'task',
      entityId: task.id,
      userId: req.user!.id,
      projectId: projectId as string,
      data: { status: task.status, priority: task.priority, assignees: assigneeIds || [] },
    }).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'task',
      entityId: task.id,
      entityName: title,
      projectId: projectId as string,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建任务失败' } });
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   get:
 *     summary: 获取任务详情
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 任务ID
 *     responses:
 *       200:
 *         description: 任务详情
 *       404:
 *         description: 任务不存在
 */
// GET /api/tasks - 全局任务列表（跨项目、支持多维度筛选）
router.get('/tasks', async (req: Request, res: Response) => {
  try {
    const {
      page = '1', pageSize = '20', status, priority, myTasks,
      projectId, assigneeId, search, sprintId, milestoneId,
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = { deletedAt: null };

    // 项目筛选
    if (projectId) {
      where.projectId = projectId;
    }

    // 状态筛选
    if (status) {
      where.status = status;
    }

    // 优先级筛选
    if (priority) {
      where.priority = priority;
    }

    // 仅显示我的任务
    if (myTasks === 'true') {
      where.assignees = {
        some: { userId: req.user!.id },
      };
    }

    // 指定指派人筛选
    if (assigneeId) {
      where.assignees = {
        some: { userId: assigneeId },
      };
    }

    // 冲刺筛选
    if (sprintId) {
      where.sprintId = sprintId;
    }

    // 里程碑筛选
    if (milestoneId) {
      where.milestoneId = milestoneId;
    }

    // 搜索标题
    if (search) {
      where.title = { contains: search };
    }

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip,
        take: size,
        orderBy: { updatedAt: 'desc' },
        include: {
          project: { select: { id: true, name: true } },
          assignees: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
          children: {
            select: { id: true, title: true, status: true, priority: true },
          },
          tags: { include: { tag: true } },
          sprint: { select: { id: true, name: true } },
          milestone: { select: { id: true, name: true, dueDate: true } },
          _count: { select: { comments: true } },
        },
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      success: true,
      data: tasks,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取任务列表失败' } });
  }
});

// GET /api/tasks/:id - 获取任务详情
router.get('/tasks/:id', async (req: Request, res: Response) => {
  try {
    const commentsPage = Math.max(1, parseInt(req.query.commentsPage as string) || 1);
    const commentsPageSize = 50;
    const commentsSkip = (commentsPage - 1) * commentsPageSize;

    const [task, totalTopLevelComments] = await Promise.all([
      prisma.task.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
        include: {
          assignees: {
            include: { user: { select: { id: true, username: true, avatar: true } } },
          },
          children: {
            include: {
              assignees: {
                include: { user: { select: { id: true, username: true, avatar: true } } },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          parent: {
            select: { id: true, title: true, status: true },
          },
          dependencies: {
            include: {
              targetTask: {
                select: { id: true, title: true, status: true, priority: true },
              },
            },
          },
          dependents: {
            include: {
              sourceTask: {
                select: { id: true, title: true, status: true, priority: true },
              },
            },
          },
          comments: {
            where: { parentId: null },
            include: {
              user: { select: { id: true, username: true, avatar: true } },
              replies: {
                include: {
                  user: { select: { id: true, username: true, avatar: true } },
                },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'desc' },
            skip: commentsSkip,
            take: commentsPageSize,
          },
          tags: { include: { tag: true } },
          requirement: {
            select: { id: true, title: true, status: true },
          },
          milestone: {
            select: { id: true, name: true, dueDate: true, status: true },
          },
          project: { select: { id: true, name: true } },
        },
      }),
      prisma.taskComment.count({
        where: { taskId: req.params.id as string, parentId: null },
      }),
    ]);

    if (!task) {
      res.status(404).json({ success: false, error: { message: '任务不存在' } });
      return;
    }

    res.json({
      success: true,
      data: task,
      commentsPagination: {
        page: commentsPage,
        pageSize: commentsPageSize,
        total: totalTopLevelComments,
        totalPages: Math.ceil(totalTopLevelComments / commentsPageSize),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取任务详情失败' } });
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   put:
 *     summary: 更新任务
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: 任务ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               status:
 *                 type: string
 *               priority:
 *                 type: string
 *               assigneeIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: 任务更新成功
 */
// PUT /api/tasks/:id - 更新任务
router.put('/tasks/:id', authorize('update', 'Task'), async (req: Request, res: Response) => {
  try {
    const {
      title,
      description,
      priority,
      status,
      startDate,
      endDate,
      estimatedHours,
      actualHours,
      progress,
      parentId,
      requirementId,
      milestoneId,
      sprintId,
      assigneeIds,
      storyPoints,
      isKeyTask,
      schemeId,
      taskGoal,
      helpers,
      acceptanceStandard,
      acceptanceDate,
      taskRemark,
    } = req.body;

    // 查询当前指派人和任务信息（用于推送）
    const existingTask = await prisma.task.findUnique({
      where: { id: req.params.id as string },
      select: { title: true, projectId: true, status: true },
    });

    const existingAssignees = await prisma.taskAssignee.findMany({
      where: { taskId: req.params.id as string },
      select: { userId: true },
    });
    const oldAssigneeIds = existingAssignees.map((a) => a.userId);

    // 状态转换校验
    if (status !== undefined && existingTask) {
      const validationError = await validateStatusTransition(
        existingTask.projectId,
        existingTask.status,
        status,
      );
      if (validationError) {
        res.status(400).json({ success: false, error: { message: validationError } });
        return;
      }
    }

    // 依赖约束检查：当任务状态变为"进行中"时，检查未完成的前置依赖
    const warnings: string[] = [];
    if (status !== undefined && existingTask && existingTask.status !== status) {
      const inProgressStatuses = ['in_progress', '进行中'];
      if (inProgressStatuses.includes(status) && !inProgressStatuses.includes(existingTask.status)) {
        const unfinishedDeps = await getUnfinishedDependencies(prisma, req.params.id as string);
        for (const dep of unfinishedDeps) {
          warnings.push(`前置任务"${dep.title}"尚未完成（当前状态: ${dep.status}）`);
        }
      }
    }

    const task = await prisma.$transaction(async (tx) => {
      const data: any = {};
      if (title !== undefined) {data.title = title;}
      if (description !== undefined) {data.description = description;}
      if (priority !== undefined) {data.priority = priority;}
      if (status !== undefined) {data.status = status;}
      if (startDate !== undefined) {data.startDate = startDate ? new Date(startDate) : null;}
      if (endDate !== undefined) {data.endDate = endDate ? new Date(endDate) : null;}
      if (estimatedHours !== undefined) {data.estimatedHours = estimatedHours;}
      if (actualHours !== undefined) {data.actualHours = actualHours;}
      if (progress !== undefined) {data.progress = progress;}
      if (parentId !== undefined) {data.parentId = parentId;}
      if (requirementId !== undefined) {data.requirementId = requirementId;}
      if (milestoneId !== undefined) {data.milestoneId = milestoneId;}
      if (sprintId !== undefined) {data.sprintId = sprintId;}
      if (storyPoints !== undefined) {data.storyPoints = storyPoints;}
      if (isKeyTask !== undefined) {data.isKeyTask = isKeyTask;}
      if (schemeId !== undefined) {data.schemeId = schemeId;}
      if (taskGoal !== undefined) {data.taskGoal = taskGoal;}
      if (helpers !== undefined) {data.helpers = helpers;}
      if (acceptanceStandard !== undefined) {data.acceptanceStandard = acceptanceStandard;}
      if (acceptanceDate !== undefined) {data.acceptanceDate = acceptanceDate ? new Date(acceptanceDate) : null;}
      if (taskRemark !== undefined) {data.taskRemark = taskRemark;}

      const updated = await tx.task.update({
        where: { id: req.params.id as string },
        data,
      });

      if (assigneeIds !== undefined) {
        // 先删除旧分配，再创建新分配
        await tx.taskAssignee.deleteMany({ where: { taskId: req.params.id as string } });
        if (Array.isArray(assigneeIds) && assigneeIds.length > 0) {
          await tx.taskAssignee.createMany({
            data: assigneeIds.map((userId: string) => ({
              taskId: req.params.id as string,
              userId,
            })),
          });
        }
      }

      return updated;
    });

    const fullTask = await prisma.task.findUnique({
      where: { id: task.id },
      include: {
        assignees: {
          include: { user: { select: { id: true, username: true, avatar: true } } },
        },
        children: {
          select: { id: true, title: true, status: true, priority: true },
        },
        dependencies: {
          include: {
            targetTask: {
              select: { id: true, title: true, status: true, priority: true },
            },
          },
        },
        dependents: {
          include: {
            sourceTask: {
              select: { id: true, title: true, status: true, priority: true },
            },
          },
        },
        _count: { select: { comments: true } },
      },
    });

    res.json({ success: true, data: fullTask, warnings });

    // 清除仪表盘缓存
    invalidateProjectDashboardCache(existingTask!.projectId).catch(() => {});
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'task',
      entityId: req.params.id as string,
      entityName: existingTask?.title || task.title,
      projectId: existingTask?.projectId,
      changes: { updatedFields: { from: null, to: Object.keys(req.body).filter(k => k !== 'assigneeIds') } },
      req,
    }).catch(() => {});

    // WebSocket 推送：通知相关用户任务已更新 + @提及处理
    try {
      const currentAssigneeIds = assigneeIds !== undefined
        ? (Array.isArray(assigneeIds) ? assigneeIds : [])
        : oldAssigneeIds;

      // 合并新旧指派人列表，去重
      const allRelevantUserIds = [...new Set([...oldAssigneeIds, ...currentAssigneeIds])];

      // 处理 @提及
      const mentionedIds = description ? extractMentions(description) : [];
      const mentionNotifyIds = mentionedIds.filter((id) => id !== req.user!.id);

      if (allRelevantUserIds.length > 0 && existingTask) {
        pushToUsers(allRelevantUserIds, 'task:updated', {
          taskId: req.params.id as string,
          title: existingTask.title,
          changes: { status, priority, assigneeIds: currentAssigneeIds },
        });

        // 为指派人批量创建通知（排除被提及的用户避免重复通知）
        const taskTitle = existingTask.title;
        const assigneeOnlyIds = currentAssigneeIds.filter((uid: string) => !mentionNotifyIds.includes(uid));
        if (assigneeOnlyIds.length > 0) {
          // 批量检查通知偏好（1 次 DB 查询替代 N 次）
          const assigneePrefs = await shouldPushNotificationBatch(assigneeOnlyIds, 'task_updated');

          // 批量创建通知
          await prisma.notification.createMany({
            data: assigneeOnlyIds.map((userId) => ({
              userId,
              title: '任务更新',
              content: `任务 "${taskTitle}" 已更新`,
              type: 'task_updated',
              link: `/projects/${existingTask.projectId}`,
            })),
          });

          // 获取刚创建的通知 ID（用于推送）
          const assigneeNotifs = await prisma.notification.findMany({
            where: {
              userId: { in: assigneeOnlyIds },
              type: 'task_updated',
              link: `/projects/${existingTask.projectId}`,
            },
            orderBy: { createdAt: 'desc' },
            take: assigneeOnlyIds.length,
          });
          const notifByUser = Object.fromEntries(assigneeNotifs.map((n) => [n.userId, n]));

          // 推送（仅对允许的用户）
          for (const userId of assigneeOnlyIds) {
            const notif = notifByUser[userId];
            if (notif && assigneePrefs[userId]) {
              pushNotification(userId, {
                id: notif.id,
                title: notif.title,
                content: notif.content,
                type: notif.type,
                link: notif.link || undefined,
              });
            }
          }
        }
      }

      // 为被 @提及 的用户批量创建通知
      if (mentionNotifyIds.length > 0) {
        // 批量检查通知偏好（1 次 DB 查询替代 N 次）
        const mentionPrefs = await shouldPushNotificationBatch(mentionNotifyIds, 'mention');

        // 批量创建通知
        await prisma.notification.createMany({
          data: mentionNotifyIds.map((userId) => ({
            userId,
            title: '提及通知',
            content: `您在任务 "${existingTask?.title}" 中被提起了`,
            type: 'mention',
            link: `/projects/${existingTask?.projectId}`,
          })),
        });

        // 获取刚创建的通知 ID（用于推送）
        const mentionNotifs = await prisma.notification.findMany({
          where: {
            userId: { in: mentionNotifyIds },
            type: 'mention',
            link: `/projects/${existingTask?.projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: mentionNotifyIds.length,
        });
        const mentionNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

        // 推送（仅对允许的用户）
        for (const userId of mentionNotifyIds) {
          const notif = mentionNotifByUser[userId];
          if (notif && mentionPrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 任务更新推送失败:');
    }

    // 自动化规则触发器（异步）
    if (status !== undefined && existingTask && existingTask.status !== status) {
      triggerAutomationRules(req.params.id as string, existingTask.status, status, existingTask.projectId).catch(() => {});
      executeAutomationRules({
        event: 'task_status_changed',
        entityType: 'task',
        entityId: req.params.id as string,
        userId: req.user!.id,
        projectId: existingTask.projectId,
        data: { oldStatus: existingTask.status, newStatus: status, priority: task.priority },
      }).catch(() => {});
      // 集成推送（异步）：向已配置的 IM 推送任务变更通知
      pushTaskEventToIntegrations({
        projectId: existingTask.projectId,
        event: `任务状态变更`,
        title: existingTask.title,
        content: `「${existingTask.status}」→「${status}」`,
        link: `/projects/${existingTask.projectId}/scheduling`,
        taskData: { id: req.params.id as string, title: existingTask.title, oldStatus: existingTask.status, newStatus: status },
      }).catch(() => {});
    }

    // 自动化规则：任务分配变更触发（异步）
    if (assigneeIds !== undefined && existingTask) {
      triggerOnTaskAssigned(req.params.id as string, existingTask.projectId).catch(() => {});
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新任务失败' } });
  }
});

// DELETE /api/tasks/:id - 删除任务
router.delete('/tasks/:id', authorize('delete', 'Task'), async (req: Request, res: Response) => {
  try {
    const task = await prisma.task.findUnique({ where: { id: req.params.id as string }, select: { title: true, projectId: true } });
    await prisma.task.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });

    // 清除仪表盘缓存
    invalidateProjectDashboardCache(task!.projectId).catch(() => {});
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'task',
      entityId: req.params.id as string,
      entityName: task?.title,
      projectId: task?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除任务失败' } });
  }
});

// POST /api/tasks/:id/dependencies - 添加依赖
router.post('/tasks/:id/dependencies', authorize('manage', 'Task'), async (req: Request, res: Response) => {
  try {
    const { targetTaskId, type } = req.body;
    const sourceTaskId = req.params.id as string;

    if (!targetTaskId) {
      res.status(400).json({ success: false, error: { message: 'targetTaskId 为必填项' } });
      return;
    }

    // 不能依赖自身
    if (targetTaskId === sourceTaskId) {
      res.status(400).json({ success: false, error: { message: '任务不能依赖自身' } });
      return;
    }

    // 验证依赖类型
    const validTypes = ['FS', 'FF', 'SS', 'SF'];
    const depType = type || 'FS';
    if (!validTypes.includes(depType)) {
      res.status(400).json({ success: false, error: { message: `无效的依赖类型: "${depType}"，有效类型: ${validTypes.join(', ')}` } });
      return;
    }

    // 检查目标任务是否存在
    const targetTask = await prisma.task.findUnique({
      where: { id: targetTaskId, deletedAt: null },
      select: { id: true, title: true, status: true, priority: true },
    });
    if (!targetTask) {
      res.status(404).json({ success: false, error: { message: '目标任务不存在' } });
      return;
    }

    // 检查是否已存在相同依赖
    const existingDep = await prisma.taskDependency.findUnique({
      where: {
        sourceTaskId_targetTaskId: { sourceTaskId, targetTaskId },
      },
    });
    if (existingDep) {
      res.status(400).json({ success: false, error: { message: '该依赖关系已存在' } });
      return;
    }

    // 循环依赖检测
    const hasCycle = await detectCycle(prisma, sourceTaskId, targetTaskId);
    if (hasCycle) {
      res.status(400).json({ success: false, error: { message: '添加此依赖会形成循环依赖，操作被拒绝' } });
      return;
    }

    const dependency = await prisma.taskDependency.create({
      data: {
        sourceTaskId,
        targetTaskId,
        type: depType,
      },
      include: {
        targetTask: {
          select: { id: true, title: true, status: true, priority: true },
        },
      },
    });

    res.status(201).json({ success: true, data: dependency });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '添加任务依赖失败' } });
  }
});

// DELETE /api/tasks/:id/dependencies/:depId - 移除依赖
router.delete('/tasks/:id/dependencies/:depId', authorize('manage', 'Task'), async (req: Request, res: Response) => {
  try {
    await prisma.taskDependency.delete({
      where: { id: req.params.depId as string },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '移除任务依赖失败' } });
  }
});

// GET /api/tasks/:id/dependency-impact - 依赖影响分析
router.get('/tasks/:id/dependency-impact', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.id as string;

    // 检查任务是否存在
    const task = await prisma.task.findUnique({
      where: { id: taskId, deletedAt: null },
      select: { id: true, title: true, status: true, projectId: true },
    });
    if (!task) {
      res.status(404).json({ success: false, error: { message: '任务不存在' } });
      return;
    }

    // 直接下游：依赖此任务的任务（即 dependents）
    const directDependents = await prisma.taskDependency.findMany({
      where: { targetTaskId: taskId },
      include: {
        sourceTask: {
          select: { id: true, title: true, status: true, priority: true, startDate: true, endDate: true },
        },
      },
    });

    const directDownstream = directDependents.map((d) => ({
      id: d.sourceTask.id,
      title: d.sourceTask.title,
      status: d.sourceTask.status,
      priority: d.sourceTask.priority,
      dependencyType: d.type,
      startDate: d.sourceTask.startDate,
      endDate: d.sourceTask.endDate,
    }));

    // 间接下游：递归BFS查找
    const indirectDownstream: Array<{
      id: string;
      title: string;
      status: string;
      priority: string;
      dependencyType: string;
      level: number;
      startDate: Date | null;
      endDate: Date | null;
    }> = [];
    const visited = new Set<string>([taskId]);
    const queue: Array<{ id: string; level: number }> = directDownstream.map((d) => ({ id: d.id, level: 1 }));

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current.id)) continue;
      visited.add(current.id);

      if (current.level > 1) {
        const currentTask = await prisma.task.findUnique({
          where: { id: current.id, deletedAt: null },
          select: { id: true, title: true, status: true, priority: true, startDate: true, endDate: true },
        });
        if (currentTask) {
          const depRecord = await prisma.taskDependency.findFirst({
            where: { sourceTaskId: current.id },
            select: { type: true },
          });
          indirectDownstream.push({
            id: currentTask.id,
            title: currentTask.title,
            status: currentTask.status,
            priority: currentTask.priority,
            dependencyType: depRecord?.type || 'FS',
            level: current.level,
            startDate: currentTask.startDate,
            endDate: currentTask.endDate,
          });
        }
      }

      // 查找当前任务的下游
      const nextDeps = await prisma.taskDependency.findMany({
        where: { targetTaskId: current.id },
        select: { sourceTaskId: true },
      });
      for (const dep of nextDeps) {
        if (!visited.has(dep.sourceTaskId)) {
          queue.push({ id: dep.sourceTaskId, level: current.level + 1 });
        }
      }
    }

    // 受影响的Sprint和里程碑
    const allDownstreamIds = [...directDownstream.map((d) => d.id), ...indirectDownstream.map((d) => d.id)];
    let affectedSprints: Array<{ id: string; name: string; status: string }> = [];
    let affectedMilestones: Array<{ id: string; name: string; dueDate: Date | null; status: string }> = [];

    if (allDownstreamIds.length > 0) {
      const downstreamTasks = await prisma.task.findMany({
        where: { id: { in: allDownstreamIds }, deletedAt: null },
        select: { sprintId: true, milestoneId: true },
      });

      const sprintIds = [...new Set(downstreamTasks.map((t) => t.sprintId).filter(Boolean))] as string[];
      const milestoneIds = [...new Set(downstreamTasks.map((t) => t.milestoneId).filter(Boolean))] as string[];

      if (sprintIds.length > 0) {
        affectedSprints = await prisma.sprint.findMany({
          where: { id: { in: sprintIds } },
          select: { id: true, name: true, status: true },
        });
      }

      if (milestoneIds.length > 0) {
        affectedMilestones = await prisma.milestone.findMany({
          where: { id: { in: milestoneIds } },
          select: { id: true, name: true, dueDate: true, status: true },
        });
      }
    }

    res.json({
      success: true,
      data: {
        task: { id: task.id, title: task.title, status: task.status },
        directDownstream,
        indirectDownstream,
        affectedSprints,
        affectedMilestones,
        totalImpactedTasks: directDownstream.length + indirectDownstream.length,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '依赖影响分析失败:');
    res.status(500).json({ success: false, error: { message: '依赖影响分析失败' } });
  }
});

// PATCH /api/tasks/batch-update - 批量更新任务
router.patch('/tasks/batch-update', async (req: Request, res: Response) => {
  try {
    const { taskIds, data } = req.body as {
      taskIds: string[];
      data: {
        status?: string;
        priority?: string;
        assigneeIds?: string[];
        milestoneId?: string;
        sprintId?: string;
        startDate?: string;
        endDate?: string;
      };
    };

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'taskIds 必须为非空数组' } });
      return;
    }

    if (!data || Object.keys(data).length === 0) {
      res.status(400).json({ success: false, error: { message: 'data 不能为空' } });
      return;
    }

    // 批量状态转换校验
    if (data.status !== undefined) {
      const tasks = await prisma.task.findMany({
        where: { id: { in: taskIds }, deletedAt: null },
        select: { id: true, projectId: true, status: true },
      });

      if (tasks.length < taskIds.length) {
        res.status(400).json({
          success: false,
          error: { message: '部分任务不存在或已被删除' },
        });
        return;
      }

      // 按项目去重校验
      const projectIds = [...new Set(tasks.map((t) => t.projectId))];

      for (const pid of projectIds) {
        // 确保默认工作流存在
        await ensureDefaultWorkflow(pid);

        const workflow = await prisma.workflow.findFirst({
          where: { projectId: pid, entityType: 'task', isDefault: true },
          include: {
            states: true,
            transitions: {
              include: {
                fromState: { select: { name: true } },
                toState: { select: { name: true } },
              },
            },
          },
        });

        const projectTasks = tasks.filter((t) => t.projectId === pid);

        if (!workflow) {
          // 没有工作流，检查新状态是否是系统默认状态
          const validStatuses = Object.keys(DEFAULT_STATUSES);
          if (!validStatuses.includes(data.status!)) {
            res.status(400).json({
              success: false,
              error: { message: `项目 ${pid} 没有工作流，无效的状态: "${data.status}"` },
            });
            return;
          }
          continue;
        }

        // 检查目标状态是否在工作流中
        const targetState = workflow.states.find((s) => s.name === data.status);
        if (!targetState) {
          const stateNames = workflow.states.map((s) => s.name).join(', ');
          res.status(400).json({
            success: false,
            error: { message: `状态 "${data.status}" 不在工作流定义中。可用状态: ${stateNames}` },
          });
          return;
        }

        // 检查每个任务的转换是否合法
        for (const task of projectTasks) {
          if (task.status === data.status) {continue;}

          const hasTransition = workflow.transitions.some(
            (t) => t.fromState.name === task.status && t.toState.name === data.status,
          );

          if (!hasTransition) {
            res.status(400).json({
              success: false,
              error: {
                message: `任务 "${task.id}" 不能从 "${task.status}" 转换到 "${data.status}"`,
              },
            });
            return;
          }
        }
      }
    }

    const { assigneeIds, startDate, endDate, ...taskData } = data;

    const updateData: Record<string, unknown> = { ...taskData };
    if (startDate !== undefined) updateData.startDate = startDate ? new Date(startDate) : null;
    if (endDate !== undefined) updateData.endDate = endDate ? new Date(endDate) : null;

    await prisma.$transaction(async (tx) => {
      // 批量更新 task 基础字段
      if (Object.keys(updateData).length > 0) {
        await tx.task.updateMany({
          where: { id: { in: taskIds }, deletedAt: null },
          data: updateData,
        });
      }

      // 处理 assigneeIds：先删除旧分配，再批量创建
      if (assigneeIds !== undefined) {
        await tx.taskAssignee.deleteMany({
          where: { taskId: { in: taskIds } },
        });
        if (Array.isArray(assigneeIds) && assigneeIds.length > 0) {
          const assigneeData: { taskId: string; userId: string }[] = [];
          for (const taskId of taskIds) {
            for (const userId of assigneeIds) {
              assigneeData.push({ taskId, userId });
            }
          }
          await tx.taskAssignee.createMany({ data: assigneeData });
        }
      }
    });

    res.json({ success: true, data: { updatedCount: taskIds.length } });

    // 审计日志（异步）
    const tasks = await prisma.task.findMany({
      where: { id: { in: taskIds } },
      select: { id: true, title: true, projectId: true },
    });

    // 清除所有相关项目的仪表盘缓存
    const affectedProjectIds = [...new Set(tasks.map((t) => t.projectId))];
    for (const pid of affectedProjectIds) {
      invalidateProjectDashboardCache(pid).catch(() => {});
    }
    invalidateOverviewCache(req.user!.id).catch(() => {});

    for (const t of tasks) {
      logAudit({
        userId: req.user!.id,
        action: 'UPDATE',
        entityType: 'task',
        entityId: t.id,
        entityName: t.title,
        projectId: t.projectId,
        req,
      }).catch(() => {});
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '批量更新任务失败' } });
  }
});

// GET /api/tasks/:id/activity - 获取任务活动日志
router.get('/tasks/:id/activity', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.id as string;

    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: 'task',
        entityId: taskId,
      },
      include: {
        user: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const formattedLogs = logs.map((log) => {
      const changes = log.changes as Record<string, { from: unknown; to: unknown }> | null;
      const firstChange = changes ? Object.entries(changes)[0] : null;
      return {
        id: log.id,
        action: log.action,
        field: firstChange ? firstChange[0] : log.entityName || null,
        oldValue: firstChange ? firstChange[1]?.from : null,
        newValue: firstChange ? firstChange[1]?.to : null,
        userId: log.userId,
        username: log.user.username,
        createdAt: log.createdAt,
      };
    });

    res.json({ success: true, data: formattedLogs });
  } catch (error) {
    logger.error({ err: error }, '获取任务活动日志失败:');
    res.status(500).json({ success: false, error: { message: '获取活动日志失败' } });
  }
});

// DELETE /api/tasks/batch-delete - 批量软删除任务
router.delete('/tasks/batch-delete', async (req: Request, res: Response) => {
  try {
    const { taskIds } = req.body as { taskIds: string[] };

    if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'taskIds 必须为非空数组' } });
      return;
    }

    const tasks = await prisma.task.findMany({
      where: { id: { in: taskIds }, deletedAt: null },
      select: { id: true, title: true, projectId: true },
    });

    await prisma.task.updateMany({
      where: { id: { in: taskIds }, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: { deletedCount: taskIds.length } });

    // 清除所有相关项目的仪表盘缓存
    const affectedProjectIds = [...new Set(tasks.map((t) => t.projectId))];
    for (const pid of affectedProjectIds) {
      invalidateProjectDashboardCache(pid).catch(() => {});
    }
    invalidateOverviewCache(req.user!.id).catch(() => {});

    // 审计日志（异步）
    for (const t of tasks) {
      logAudit({
        userId: req.user!.id,
        action: 'DELETE',
        entityType: 'task',
        entityId: t.id,
        entityName: t.title,
        projectId: t.projectId,
        req,
      }).catch(() => {});
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '批量删除任务失败' } });
  }
});

// PUT /api/tasks/:taskId/comments/:commentId - 编辑评论（仅评论作者）
router.put('/tasks/:taskId/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    const commentId = req.params.commentId as string;
    const { content } = req.body;

    if (!content || !content.trim()) {
      res.status(400).json({ success: false, error: { message: '评论内容为必填项' } });
      return;
    }

    const comment = await prisma.taskComment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, taskId: true },
    });

    if (!comment) {
      res.status(404).json({ success: false, error: { message: '评论不存在' } });
      return;
    }

    if (comment.taskId !== taskId) {
      res.status(400).json({ success: false, error: { message: '评论不属于该任务' } });
      return;
    }

    // 仅评论作者可以编辑
    if (comment.userId !== req.user!.id) {
      res.status(403).json({ success: false, error: { message: '无权编辑此评论' } });
      return;
    }

    const updated = await prisma.taskComment.update({
      where: { id: commentId },
      data: { content: content.trim() },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '编辑评论失败' } });
  }
});

// DELETE /api/tasks/:taskId/comments/:commentId - 删除评论（仅评论作者或管理员）
router.delete('/tasks/:taskId/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const taskId = req.params.taskId as string;
    const commentId = req.params.commentId as string;

    const comment = await prisma.taskComment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, taskId: true },
    });

    if (!comment) {
      res.status(404).json({ success: false, error: { message: '评论不存在' } });
      return;
    }

    if (comment.taskId !== taskId) {
      res.status(400).json({ success: false, error: { message: '评论不属于该任务' } });
      return;
    }

    // 检查是否为评论作者或管理员
    const isAuthor = comment.userId === req.user!.id;
    const userSystemRoles = await prisma.userSystemRole.findMany({
      where: { userId: req.user!.id },
      include: { systemRole: { select: { name: true } } },
    });
    const isAdmin = userSystemRoles.some((sr) =>
      ['admin', 'super_admin', '系统管理员'].includes(sr.systemRole.name)
    );

    if (!isAuthor && !isAdmin) {
      res.status(403).json({ success: false, error: { message: '无权删除此评论' } });
      return;
    }

    await prisma.taskComment.delete({
      where: { id: commentId },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除评论失败' } });
  }
});

// POST /api/tasks/:id/comments - 添加评论
router.post('/tasks/:id/comments', async (req: Request, res: Response) => {
  try {
    const { content, parentId } = req.body;

    if (!content) {
      res.status(400).json({ success: false, error: { message: '评论内容为必填项' } });
      return;
    }

    if (parentId) {
      const parentComment = await prisma.taskComment.findUnique({
        where: { id: parentId },
        select: { taskId: true },
      });
      if (!parentComment || parentComment.taskId !== req.params.id) {
        res.status(400).json({ success: false, error: { message: '被回复的评论不存在' } });
        return;
      }
    }

    const comment = await prisma.taskComment.create({
      data: {
        taskId: req.params.id as string,
        userId: req.user!.id,
        content,
        parentId: parentId || null,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        parent: parentId
          ? { select: { id: true, userId: true, user: { select: { id: true, username: true } } } }
          : false,
      },
    });

    res.status(201).json({ success: true, data: comment });

    try {
      const task = await prisma.task.findUnique({
        where: { id: req.params.id as string },
        include: {
          assignees: { include: { user: true } },
        },
      });

      if (task) {
        const assigneeIds = task.assignees.map((a) => a.userId);
        const mentionedIds = extractMentions(content);

        const allNotifyIds = [...new Set([...assigneeIds, ...mentionedIds])]
          .filter((id) => id !== req.user!.id);

        if (allNotifyIds.length > 0) {
          pushToUsers(allNotifyIds, 'comment:added', {
            taskId: req.params.id as string,
            commentId: comment.id,
            content: content.length > 100 ? content.substring(0, 100) + '...' : content,
            userName: comment.user.username,
          });

          const assigneeNotifIds = assigneeIds.filter((id) => id !== req.user!.id);
          if (assigneeNotifIds.length > 0) {
            const assigneePrefs = await shouldPushNotificationBatch(assigneeNotifIds, 'comment_added');

            await prisma.notification.createMany({
              data: assigneeNotifIds.map((userId) => ({
                userId,
                title: '新评论',
                content: `${comment.user.username} 评论了任务 "${task.title}": ${content.length > 50 ? content.substring(0, 50) + '...' : content}`,
                type: 'comment_added',
                link: `/projects/${task.projectId}`,
              })),
            });

            const notifs = await prisma.notification.findMany({
              where: {
                userId: { in: assigneeNotifIds },
                type: 'comment_added',
                link: `/projects/${task.projectId}`,
              },
              orderBy: { createdAt: 'desc' },
              take: assigneeNotifIds.length,
            });
            const notifByUser = Object.fromEntries(notifs.map((n) => [n.userId, n]));

            for (const userId of assigneeNotifIds) {
              const notif = notifByUser[userId];
              if (notif && assigneePrefs[userId]) {
                pushNotification(userId, {
                  id: notif.id,
                  title: notif.title,
                  content: notif.content,
                  type: notif.type,
                  link: notif.link || undefined,
                });
              }
              shouldSendEmail(userId, 'emailCommentAdded').then((sendEmail) => {
                if (sendEmail && task) {
                  sendEmailToUser(userId, `[新评论] ${task.title}`, getCommentEmailHtml(task.title, task.projectId, comment.user.username, content));
                }
              });
            }
          }

          const mentionOnlyIds = mentionedIds.filter(
            (id) => id !== req.user!.id && !assigneeIds.includes(id)
          );
          if (mentionOnlyIds.length > 0) {
            const mentionPrefs = await shouldPushNotificationBatch(mentionOnlyIds, 'mention');

            await prisma.notification.createMany({
              data: mentionOnlyIds.map((userId) => ({
                userId,
                title: '提及通知',
                content: `${comment.user.username} 在评论中提到了您`,
                type: 'mention',
                link: `/projects/${task.projectId}`,
              })),
            });

            const mentionNotifs = await prisma.notification.findMany({
              where: {
                userId: { in: mentionOnlyIds },
                type: 'mention',
                link: `/projects/${task.projectId}`,
              },
              orderBy: { createdAt: 'desc' },
              take: mentionOnlyIds.length,
            });
            const mNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

            for (const userId of mentionOnlyIds) {
              const notif = mNotifByUser[userId];
              if (notif && mentionPrefs[userId]) {
                pushNotification(userId, {
                  id: notif.id,
                  title: notif.title,
                  content: notif.content,
                  type: notif.type,
                  link: notif.link || undefined,
                });
              }
            }
          }
        }

        if (parentId && comment.parent && comment.parent.userId !== req.user!.id) {
          const replyNotifPref = await shouldPushNotification(comment.parent.userId, 'comment_reply');
          const replyNotif = await prisma.notification.create({
            data: {
              userId: comment.parent.userId,
              title: '回复通知',
              content: `${comment.user.username} 回复了您的评论: ${content.length > 50 ? content.substring(0, 50) + '...' : content}`,
              type: 'comment_reply',
              link: `/projects/${task.projectId}`,
            },
          });
          if (replyNotifPref) {
            pushNotification(comment.parent.userId, {
              id: replyNotif.id,
              title: replyNotif.title,
              content: replyNotif.content,
              type: replyNotif.type,
              link: replyNotif.link || undefined,
            });
          }
          pushToUsers([comment.parent.userId], 'comment:reply', {
            taskId: req.params.id as string,
            commentId: comment.id,
            parentCommentId: parentId,
            content: content.length > 100 ? content.substring(0, 100) + '...' : content,
            userName: comment.user.username,
          });
        }
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 评论推送失败:');
    }
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '添加评论失败' } });
  }
});

// ========== 邮件模板辅助函数 ==========

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';

function getTaskAssignedEmailHtml(taskTitle: string, projectId: string): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1677ff;">项目管理系统</h2>
      <p>您被分配了一个新任务：<strong>${escapeHtml(taskTitle)}</strong></p>
      <p>请登录系统查看详情。</p>
      <a href="${clientUrl}/projects/${encodeURIComponent(projectId)}"
         style="display: inline-block; padding: 10px 20px; background: #1677ff; color: #fff; text-decoration: none; border-radius: 4px;">
        查看任务
      </a>
    </div>`;
}

function getCommentEmailHtml(taskTitle: string, projectId: string, commenter: string, content: string): string {
  const preview = content.length > 100 ? content.substring(0, 100) + '...' : content;
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1677ff;">项目管理系统</h2>
      <p><strong>${escapeHtml(commenter)}</strong> 评论了任务 "<strong>${escapeHtml(taskTitle)}</strong>"：</p>
      <blockquote style="border-left: 3px solid #1677ff; padding: 10px; margin: 10px 0; background: #f5f5f5;">
        ${escapeHtml(preview)}
      </blockquote>
      <a href="${clientUrl}/projects/${encodeURIComponent(projectId)}"
         style="display: inline-block; padding: 10px 20px; background: #1677ff; color: #fff; text-decoration: none; border-radius: 4px;">
        查看详情
      </a>
    </div>`;
}

export default router;