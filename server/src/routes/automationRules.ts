import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import { sendEmailToUser, shouldSendEmail } from '../services/emailService';

const router = Router();
router.use(authenticate);

// GET /api/automation-rules - 获取自动化规则列表
router.get('/automation-rules', async (req: Request, res: Response) => {
  try {
    const projectId = req.query.projectId as string;
    const where: Record<string, unknown> = {};
    if (projectId) where.projectId = projectId;

    const rules = await prisma.automationRule.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: rules.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        name: r.name,
        triggerEvent: r.triggerEvent,
        triggerCondition: r.triggerCondition,
        actionType: r.actionType,
        actionConfig: r.actionConfig || {},
        enabled: r.enabled,
      })),
    });
  } catch {
    res.json({ success: true, data: [] });
  }
});

// POST /api/automation-rules - 创建自动化规则
router.post('/automation-rules', requireRole('admin', 'project_manager'), async (req: Request, res: Response) => {
  try {
    const { projectId, name, triggerEvent, triggerCondition, actionType, actionConfig } = req.body;

    const rule = await prisma.automationRule.create({
      data: {
        projectId,
        name,
        triggerEvent,
        triggerCondition: triggerCondition || '',
        actionType,
        actionConfig: actionConfig || {},
      },
    });

    res.json({ success: true, data: { id: rule.id, name: rule.name } });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建规则失败' } });
  }
});

// PUT /api/automation-rules/:id - 更新自动化规则
router.put('/automation-rules/:id', requireRole('admin', 'project_manager'), async (req: Request, res: Response) => {
  try {
    const { name, triggerEvent, triggerCondition, actionType, actionConfig, enabled } = req.body;
    const data: Record<string, unknown> = {};

    if (name !== undefined) data.name = name;
    if (triggerEvent !== undefined) data.triggerEvent = triggerEvent;
    if (triggerCondition !== undefined) data.triggerCondition = triggerCondition;
    if (actionType !== undefined) data.actionType = actionType;
    if (actionConfig !== undefined) data.actionConfig = actionConfig;
    if (enabled !== undefined) data.enabled = enabled;

    await prisma.automationRule.update({
      where: { id: req.params.id as string },
      data,
    });

    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新规则失败' } });
  }
});

// DELETE /api/automation-rules/:id - 删除自动化规则
router.delete('/automation-rules/:id', requireRole('admin', 'project_manager'), async (req: Request, res: Response) => {
  try {
    await prisma.automationRule.delete({
      where: { id: req.params.id as string },
    });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除规则失败' } });
  }
});

// GET /api/automation-rules/:id/logs - 获取规则执行日志
router.get('/automation-rules/:id/logs', async (req: Request, res: Response) => {
  try {
    const ruleId = req.params.id as string;
    const success = req.query.success as string | undefined;
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = Math.min(parseInt(req.query.pageSize as string) || 50, 100);

    const where: Record<string, unknown> = { ruleId };
    if (success !== undefined) {
      where.success = success === 'true';
    }

    const [logs, total] = await Promise.all([
      prisma.automationExecutionLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.automationExecutionLog.count({ where }),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取执行日志失败' } });
  }
});

// ========== 触发的所有事件类型 ==========

type TriggerEvent = 'status_change' | 'task_assigned' | 'task_due' | 'priority_change';

// 供其他模块调用的：任务状态变更时触发自动化规则
export async function triggerAutomationRules(
  taskId: string,
  oldStatus: string,
  newStatus: string,
  projectId: string,
): Promise<void> {
  await executeAutomationRules('status_change', projectId, taskId, { oldStatus, newStatus });
}

// 任务分配时触发
export async function triggerOnTaskAssigned(taskId: string, projectId: string): Promise<void> {
  await executeAutomationRules('task_assigned', projectId, taskId, {});
}

// 任务即将到期时触发
export async function triggerOnTaskDue(taskId: string, projectId: string): Promise<void> {
  await executeAutomationRules('task_due', projectId, taskId, {});
}

// ========== 核心执行逻辑 ==========

async function executeAutomationRules(
  triggerEvent: TriggerEvent,
  projectId: string,
  taskId: string,
  extra: Record<string, unknown>,
): Promise<void> {
  try {
    const rules = await prisma.automationRule.findMany({
      where: { projectId, triggerEvent, enabled: true },
    });

    if (rules.length === 0) return;

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: { assignees: { include: { user: true } } },
    });

    if (!task) return;

    for (const rule of rules) {
      await executeAction(rule.actionType, rule.actionConfig as Record<string, unknown> | null, task, extra, projectId);
    }
  } catch {
    // 静默失败，不影响主流程
  }
}

async function executeAction(
  actionType: string,
  config: Record<string, unknown> | null,
  task: { id: string; title: string; status: string; priority: string; assignees: Array<{ userId: string; user: { id: string; username: string } }> },
  extra: Record<string, unknown>,
  projectId: string,
): Promise<void> {
  const cfg = config || {};

  if (actionType === 'notify') {
    const defaultMsg = task.status === 'done'
      ? `任务 "${task.title}" 已完成`
      : `任务 "${task.title}" 状态变更`;
    const notifMsg = (cfg.messageTemplate as string) || defaultMsg;

    for (const assignee of task.assignees) {
      const title = `任务更新: ${task.title}`;
      await prisma.notification.create({
        data: {
          userId: assignee.userId,
          title,
          content: notifMsg,
          type: 'info',
          link: `/projects/${projectId}/scheduling`,
        },
      }).catch(() => {});

      if (await shouldSendEmail(assignee.userId, 'task')) {
        sendEmailToUser(assignee.userId, title, notifMsg).catch(() => {});
      }
    }
  } else if (actionType === 'assign') {
    // 自动分配任务给指定成员
    const targetUserId = cfg.assigneeId as string;
    if (targetUserId) {
      await prisma.taskAssignee.upsert({
        where: { taskId_userId: { taskId: task.id, userId: targetUserId } },
        create: { taskId: task.id, userId: targetUserId },
        update: {},
      }).catch(() => {});
    }
  } else if (actionType === 'set_field') {
    const ALLOWED_FIELDS = ['status', 'priority', 'title', 'description', 'dueDate', 'sprintId'];
    const updates: Record<string, unknown> = {};
    if (cfg.field && cfg.value !== undefined && ALLOWED_FIELDS.includes(cfg.field as string)) {
      updates[cfg.field as string] = cfg.value;
      await prisma.task.update({
        where: { id: task.id },
        data: updates,
      }).catch(() => {});
    }
  } else if (actionType === 'webhook') {
    const url = cfg.url as string;
    const BLOCKED_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', '::1', '169.254.169.254'];
    if (url) {
      try {
        const parsed = new URL(url);
        if (BLOCKED_HOSTS.includes(parsed.hostname) || parsed.hostname.startsWith('10.') || parsed.hostname.startsWith('172.') || parsed.hostname.startsWith('192.168.')) {
          return;
        }
      } catch {
        return;
      }
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, extra, timestamp: new Date().toISOString() }),
      }).catch(() => {});
    }
  }
}

export default router;