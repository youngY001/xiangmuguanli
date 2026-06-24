import prisma from '../config/database';
import { Request } from 'express';
import logger from '../config/logger';

/**
 * 记录审计日志
 * @param req Express Request (获取 userId, ip, userAgent)
 * @param action CREATE | UPDATE | DELETE | RESTORE
 * @param entityType 实体类型 (budget | cost_entry)
 * @param entityId 实体ID
 * @param changes 变更内容 { field: { old, new } }
 */
export async function logAudit(
  req: Request,
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE',
  entityType: string,
  entityId: string,
  changes?: Record<string, { old: unknown; new: unknown }>,
) {
  try {
    const projectId = (req as any).__projectId || null;
    await prisma.auditLog.create({
      data: {
        userId: req.user!.id,
        action,
        entityType,
        entityId,
        entityName: req.body?.description || req.body?.name || null,
        projectId,
        changes: (changes as any) || undefined,
        ipAddress: req.ip || req.socket?.remoteAddress || null,
        userAgent: req.headers['user-agent'] || null,
      },
    });
  } catch (err) {
    // 审计日志记录失败不应影响主业务流程
    logger.error({ err: err }, '审计日志记录失败:');
  }
}