import prisma from '../config/database';
import logger from '../config/logger';
import type { Request } from 'express';

interface LogAuditParams {
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName?: string;
  projectId?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  changes?: Record<string, any>;
  req?: Request;
}

/**
 * 审计日志工具：记录 CRUD 操作
 * 写入失败不影响主流程（try/catch 包裹）
 */
export async function logAudit(params: LogAuditParams): Promise<void> {
  try {
    const ipAddress = params.req?.ip || params.req?.socket?.remoteAddress || undefined;
    const userAgent = params.req?.headers?.['user-agent'] || undefined;

    await prisma.auditLog.create({
      data: {
        userId: params.userId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        entityName: params.entityName || null,
        projectId: params.projectId || null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        changes: (params.changes || undefined) as any,
        ipAddress,
        userAgent,
      },
    });
  } catch (error) {
    // 审计日志写入失败不影响主流程
    logger.error({ err: error }, '[AuditLog] 写入审计日志失败');
  }
}

/**
 * 比较两个对象的字段差异，返回 changes 对象
 * 用于在 PUT 操作时记录变更内容
 */
export function diffChanges(
  oldData: Record<string, unknown>,
  newData: Record<string, unknown>,
  excludeFields: string[] = ['updatedAt', 'createdAt'],
): Record<string, { from: unknown; to: unknown }> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const changes: Record<string, any> = {};

  for (const key of Object.keys(newData)) {
    if (excludeFields.includes(key)) {continue;}

    const oldVal = oldData[key];
    const newVal = newData[key];

    // 简单值比较（忽略 undefined 对比 null 等边界）
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changes[key] = { from: oldVal, to: newVal };
    }
  }

  return changes;
}