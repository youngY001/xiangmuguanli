import prisma from '../config/database';
import logger from '../config/logger';

interface RuleContext {
  event: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  projectId?: string;
  data?: Record<string, unknown>;
}

export async function executeAutomationRules(context: RuleContext): Promise<void> {
  const rules = await prisma.automationRule.findMany({
    where: {
      projectId: context.projectId,
      enabled: true,
      triggerEvent: context.event,
    },
  });

  for (const rule of rules) {
    const startTime = Date.now();
    try {
      const conditions = rule.triggerCondition ? JSON.parse(rule.triggerCondition) : null;
      if (conditions && !evaluateConditions(conditions, context)) continue;

      const actionConfig = rule.actionConfig as Record<string, unknown> | null;
      await executeAction(rule.id, rule.actionType, actionConfig, context);

      await prisma.automationExecutionLog.create({
        data: {
          ruleId: rule.id,
          triggerEvent: context.event,
          entityType: context.entityType,
          entityId: context.entityId,
          success: true,
          executionMs: Date.now() - startTime,
        },
      });
    } catch (error: any) {
      logger.error({ err: error, ruleId: rule.id }, '自动化规则执行失败');
      await prisma.automationExecutionLog.create({
        data: {
          ruleId: rule.id,
          triggerEvent: context.event,
          entityType: context.entityType,
          entityId: context.entityId,
          success: false,
          error: error.message?.substring(0, 500),
          executionMs: Date.now() - startTime,
        },
      });
    }
  }
}

function evaluateConditions(conditions: any, context: RuleContext): boolean {
  if (conditions.type === 'and') {
    return conditions.rules.every((r: any) => evaluateConditions(r, context));
  }
  if (conditions.type === 'or') {
    return conditions.rules.some((r: any) => evaluateConditions(r, context));
  }
  const { field, operator, value } = conditions;
  const fieldValue = context.data?.[field];
  switch (operator) {
    case 'eq': return fieldValue === value;
    case 'neq': return fieldValue !== value;
    case 'contains': return String(fieldValue || '').includes(String(value));
    case 'gt': return Number(fieldValue) > Number(value);
    case 'lt': return Number(fieldValue) < Number(value);
    case 'in': return Array.isArray(value) && value.includes(fieldValue);
    default: return true;
  }
}

async function executeAction(ruleId: string, actionType: string, config: Record<string, unknown> | null, context: RuleContext): Promise<void> {
  const cfg = config || {};

  switch (actionType) {
    case 'update_field': {
      if (!context.entityType || !context.entityId) return;
      const model = context.entityType as any;
      await (prisma as any)[model].update({
        where: { id: context.entityId },
        data: { [cfg.field as string]: cfg.value },
      });
      break;
    }
    case 'add_tag': {
      if (!context.entityId) return;
      const tag = await prisma.tag.findFirst({
        where: { name: cfg.tagName as string, projectId: context.projectId },
      });
      if (tag && context.entityType === 'task') {
        await prisma.taskTag.upsert({
          where: { taskId_tagId: { taskId: context.entityId, tagId: tag.id } },
          update: {},
          create: { taskId: context.entityId, tagId: tag.id },
        });
      }
      break;
    }
    case 'assign_user': {
      if (!context.entityId || context.entityType !== 'task') return;
      await prisma.taskAssignee.upsert({
        where: { taskId_userId: { taskId: context.entityId, userId: cfg.userId as string } },
        update: {},
        create: { taskId: context.entityId, userId: cfg.userId as string },
      });
      break;
    }
    case 'send_notification': {
      await prisma.notification.create({
        data: {
          userId: cfg.userId as string,
          title: (cfg.title as string) || '自动化通知',
          content: (cfg.content as string) || '',
          type: 'automation',
          link: context.entityId ? `/${context.entityType}s/${context.entityId}` : undefined,
        },
      });
      break;
    }
    case 'change_status': {
      if (!context.entityType || !context.entityId) return;
      const model2 = context.entityType as any;
      await (prisma as any)[model2].update({
        where: { id: context.entityId },
        data: { status: cfg.status },
      });
      break;
    }
    case 'notify': {
      if (!context.entityId) return;
      const task = await prisma.task.findUnique({
        where: { id: context.entityId },
        include: { assignees: true },
      });
      if (!task) return;
      const defaultMsg = task.status === 'done'
        ? `任务 "${task.title}" 已完成`
        : `任务 "${task.title}" 状态变更`;
      const notifMsg = (cfg.messageTemplate as string) || defaultMsg;
      for (const assignee of task.assignees) {
        await prisma.notification.create({
          data: {
            userId: assignee.userId,
            title: `任务更新: ${task.title}`,
            content: notifMsg,
            type: 'info',
            link: `/projects/${context.projectId}/scheduling`,
          },
        }).catch(() => {});
      }
      break;
    }
    case 'assign': {
      if (!context.entityId || context.entityType !== 'task') return;
      const targetUserId = cfg.assigneeId as string;
      if (targetUserId) {
        await prisma.taskAssignee.upsert({
          where: { taskId_userId: { taskId: context.entityId, userId: targetUserId } },
          create: { taskId: context.entityId, userId: targetUserId },
          update: {},
        }).catch(() => {});
      }
      break;
    }
    case 'set_field': {
      if (!context.entityId || context.entityType !== 'task') return;
      const ALLOWED_FIELDS = ['status', 'priority', 'title', 'description', 'dueDate', 'sprintId'];
      const updates: Record<string, unknown> = {};
      if (cfg.field && cfg.value !== undefined && ALLOWED_FIELDS.includes(cfg.field as string)) {
        updates[cfg.field as string] = cfg.value;
        await prisma.task.update({
          where: { id: context.entityId },
          data: updates,
        }).catch(() => {});
      }
      break;
    }
    case 'webhook': {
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
          body: JSON.stringify({ context, timestamp: new Date().toISOString() }),
        }).catch(() => {});
      }
      break;
    }
  }
}
