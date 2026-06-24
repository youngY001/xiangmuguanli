import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import prisma from '../config/database';
import { logAudit } from '../services/auditService';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

interface WebhookPayload {
  event: string;
  data: Record<string, unknown>;
}

router.post('/webhooks/incoming/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const integration = await prisma.integration.findFirst({
      where: { webhookToken: token as string },
      include: { project: true },
    });

    if (!integration) {
      res.status(404).json({ success: false, error: { message: '无效的 Webhook Token' } });
      return;
    }

    const payload: WebhookPayload = req.body;
    const { event, data } = payload;

    if (!event) {
      res.status(400).json({ success: false, error: { message: '缺少 event 字段' } });
      return;
    }

    switch (event) {
      case 'push':
      case 'commit': {
        await logAudit({
          userId: integration.createdBy,
          action: 'git_push',
          entityType: 'project',
          entityId: integration.projectId,
          entityName: (integration as any).project.name,
          projectId: integration.projectId,
          changes: {
            message: (data.message as string) || '代码推送',
            author: data.author || '未知',
            branch: data.branch || data.ref || 'main',
            commitUrl: data.commitUrl || data.url,
            integrationName: integration.name,
          },
        });
        break;
      }
      case 'pipeline':
      case 'build': {
        await logAudit({
          userId: integration.createdBy,
          action: 'ci_build',
          entityType: 'project',
          entityId: integration.projectId,
          entityName: (integration as any).project.name,
          projectId: integration.projectId,
          changes: {
            status: data.status || 'unknown',
            pipeline: data.pipeline || data.name || '未命名',
            duration: data.duration,
            url: data.url,
            branch: data.branch || data.ref,
            integrationName: integration.name,
          },
        });
        break;
      }
      case 'deployment': {
        await logAudit({
          userId: integration.createdBy,
          action: 'deployment',
          entityType: 'project',
          entityId: integration.projectId,
          entityName: (integration as any).project.name,
          projectId: integration.projectId,
          changes: {
            environment: data.environment || 'unknown',
            status: data.status || 'unknown',
            version: data.version,
            url: data.url,
            integrationName: integration.name,
          },
        });
        break;
      }
      default: {
        await logAudit({
          userId: integration.createdBy,
          action: 'webhook_event',
          entityType: 'project',
          entityId: integration.projectId,
          entityName: (integration as any).project.name,
          projectId: integration.projectId,
          changes: { event, data, integrationName: integration.name },
        });
      }
    }

    res.json({ success: true, message: 'Webhook 接收成功' });
  } catch (error) {
    logger.error({ err: error }, '[Incoming Webhook Error]');
    res.status(500).json({ success: false, error: { message: '处理 Webhook 失败' } });
  }
});

router.post('/projects/:projectId/webhook-token', authenticate, async (req: Request, res: Response) => {
  try {
    const token = crypto.randomBytes(32).toString('hex');
    await prisma.integration.updateMany({
      where: { projectId: req.params.projectId as string },
      data: { webhookToken: token },
    });
    res.json({ success: true, data: { token } });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '生成 Token 失败' } });
  }
});

export default router;
