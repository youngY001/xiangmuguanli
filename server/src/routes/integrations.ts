import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import prisma from '../config/database';

const router = Router();

router.use(authenticate);

/**
 * 集成类型常量
 */
export const INTEGRATION_TYPES = [
  { type: 'github', name: 'GitHub', icon: 'github' },
  { type: 'gitlab', name: 'GitLab', icon: 'gitlab' },
  { type: 'wechat_work', name: '企业微信', icon: 'wechat' },
  { type: 'feishu', name: '飞书', icon: 'feishu' },
  { type: 'dingtalk', name: '钉钉', icon: 'dingtalk' },
  { type: 'slack', name: 'Slack', icon: 'slack' },
] as const;

/**
 * 可订阅的事件类型
 */
export const SUBSCRIBABLE_EVENTS = [
  { type: 'task.created', label: '任务创建', group: '任务' },
  { type: 'task.updated', label: '任务更新', group: '任务' },
  { type: 'task.deleted', label: '任务删除', group: '任务' },
  { type: 'task.status_changed', label: '任务状态变更', group: '任务' },
  { type: 'task.assignee_changed', label: '任务指派变更', group: '任务' },
  { type: 'defect.created', label: '缺陷创建', group: '缺陷' },
  { type: 'defect.updated', label: '缺陷更新', group: '缺陷' },
  { type: 'defect.status_changed', label: '缺陷状态变更', group: '缺陷' },
  { type: 'comment.mention', label: '评论@提及', group: '评论' },
  { type: 'requirement.status_changed', label: '需求状态变更', group: '需求' },
  { type: 'sprint.started', label: 'Sprint开始', group: 'Sprint' },
  { type: 'sprint.ended', label: 'Sprint结束', group: 'Sprint' },
] as const;

/**
 * 敏感字段列表 - 返回前端时显示为 ***
 */
const SENSITIVE_FIELDS = ['secret', 'appSecret', 'corpSecret', 'token', 'accessToken'];

/**
 * 默认集成配置（含事件订阅）
 */
function getDefaultIntegrationConfig() {
  const defaultEvents = SUBSCRIBABLE_EVENTS.map((e) => ({ type: e.type, enabled: true }));
  return {
    github: { enabled: false, webhookUrl: '', secret: '', token: '', repository: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
    gitlab: { enabled: false, webhookUrl: '', secret: '', token: '', projectId: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
    wechat_work: { enabled: false, webhookUrl: '', corpId: '', corpSecret: '', agentId: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
    feishu: { enabled: false, webhookUrl: '', appId: '', appSecret: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
    dingtalk: { enabled: false, webhookUrl: '', accessToken: '', secret: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
    slack: { enabled: false, webhookUrl: '', channel: '', events: defaultEvents, projectFilter: [], pushLogs: [] },
  };
}

/**
 * 过滤敏感字段
 */
function sanitizeConfig(config: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = { ...config };
  for (const field of SENSITIVE_FIELDS) {
    if (field in sanitized) {
      const val = sanitized[field];
      sanitized[field] = val ? '***' : '';
    }
  }
  return sanitized;
}

/**
 * GET /api/projects/:projectId/integrations
 * 获取项目集成配置
 */
router.get('/:projectId/integrations', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, integrationConfig: true },
    });

    if (!project) {
      res.status(404).json({
        success: false,
        error: { message: '项目不存在' },
      });
      return;
    }

    const config = project.integrationConfig
      ? (project.integrationConfig as Record<string, unknown>)
      : getDefaultIntegrationConfig();

    // 过滤敏感字段
    const sanitized: Record<string, Record<string, unknown>> = {};
    for (const [key, value] of Object.entries(config)) {
      if (value && typeof value === 'object') {
        sanitized[key] = sanitizeConfig(value as Record<string, unknown>);
      }
    }

    res.json({ success: true, data: sanitized });
  } catch {
    res.status(500).json({
      success: false,
      error: { message: '获取集成配置失败' },
    });
  }
});

/**
 * PUT /api/projects/:projectId/integrations/:type
 * 更新单个集成配置
 */
router.put('/:projectId/integrations/:type', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const type = req.params.type as string;
    const body = req.body;

    const project = await prisma.project.findUnique({
      where: { id: projectId as string },
      select: { id: true, integrationConfig: true },
    });

    if (!project) {
      res.status(404).json({
        success: false,
        error: { message: '项目不存在' },
      });
      return;
    }

    const currentConfig = (project.integrationConfig as Record<string, Record<string, unknown>>)
      || getDefaultIntegrationConfig();

    if (!currentConfig[type]) {
      res.status(400).json({
        success: false,
        error: { message: `不支持的集成类型: ${type}` },
      });
      return;
    }

    // 合并更新，但保留服务端管理的字段（pushLogs 不由前端覆盖）
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { pushLogs: _pl, ...updateBody } = body;
    currentConfig[type] = { ...currentConfig[type], ...updateBody };

    const updated = await prisma.project.update({
      where: { id: projectId as string },
      data: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        integrationConfig: currentConfig as any,
      },
      select: { id: true, integrationConfig: true },
    });

    // 过滤敏感字段
    const sanitized: Record<string, Record<string, unknown>> = {};
    const updatedConfig = updated.integrationConfig as Record<string, Record<string, unknown>> || {};
    for (const [key, value] of Object.entries(updatedConfig)) {
      const typed = value as Record<string, unknown>;
      sanitized[key] = sanitizeConfig(typed);
    }

    res.json({ success: true, data: sanitized });
  } catch {
    res.status(500).json({
      success: false,
      error: { message: '更新集成配置失败' },
    });
  }
});

/**
 * GET /api/projects/:projectId/integrations/events
 * 获取可订阅的事件类型列表
 */
router.get('/:projectId/integrations/events', async (_req: Request, res: Response) => {
  res.json({ success: true, data: SUBSCRIBABLE_EVENTS });
});

/**
 * GET /api/projects/:projectId/integrations/:type/logs
 * 获取集成推送日志
 */
router.get('/:projectId/integrations/:type/logs', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const type = req.params.type as string;

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, integrationConfig: true },
    });

    if (!project) {
      res.status(404).json({
        success: false,
        error: { message: '项目不存在' },
      });
      return;
    }

    const config = (project.integrationConfig as Record<string, Record<string, unknown>>) || {};
    const integration = config[type] as Record<string, unknown> | undefined;

    if (!integration) {
      res.status(400).json({
        success: false,
        error: { message: `不支持的集成类型: ${type}` },
      });
      return;
    }

    const logs = (integration.pushLogs as Array<Record<string, unknown>>) || [];
    res.json({ success: true, data: logs });
  } catch {
    res.status(500).json({
      success: false,
      error: { message: '获取推送日志失败' },
    });
  }
});

/**
 * POST /api/projects/:projectId/integrations/:type/test
 * 测试集成连接
 */
router.post('/:projectId/integrations/:type/test', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const type = req.params.type as string;

    const project = await prisma.project.findUnique({
      where: { id: projectId as string },
      select: { id: true, integrationConfig: true },
    });

    if (!project) {
      res.status(404).json({
        success: false,
        error: { message: '项目不存在' },
      });
      return;
    }

    const config = (project.integrationConfig as Record<string, Record<string, unknown>>) || {};
    const integration = config[type] as Record<string, unknown> | undefined;

    if (!integration || !integration.enabled) {
      res.status(400).json({
        success: false,
        error: { message: '该集成未启用或未配置' },
      });
      return;
    }

    const webhookUrl = integration.webhookUrl as string;
    if (!webhookUrl) {
      res.status(400).json({
        success: false,
        error: { message: 'Webhook URL未配置' },
      });
      return;
    }

    // IM 类型：发送测试消息
    const imTypes = ['wechat_work', 'feishu', 'dingtalk', 'slack'];
    if (imTypes.includes(type)) {
      await sendImTestMessage(type, webhookUrl);
    } else if (type === 'github' || type === 'gitlab') {
      // Git 类型：验证 webhook URL 可访问（尝试 HEAD 请求）
      const resp = await fetch(webhookUrl, { method: 'HEAD' }).catch(() => null);
      if (!resp || !resp.ok) {
        res.status(400).json({
          success: false,
          error: { message: `无法访问 ${type} Webhook URL` },
        });
        return;
      }
    }

    res.json({
      success: true,
      data: { message: '测试连接成功' },
    });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : '测试连接失败';
    res.status(500).json({
      success: false,
      error: { message: errMsg },
    });
  }
});

/**
 * 发送 IM 测试消息
 */
async function sendImTestMessage(type: string, webhookUrl: string): Promise<void> {
  const testMessage = {
    msgtype: type === 'dingtalk' ? 'text' : type === 'feishu' ? 'text' : 'markdown',
    text: {
      content: `项目管理器 - 测试消息\n这是一条来自项目管理器的测试通知。`,
    },
    markdown: {
      content: `**项目管理器** - 测试消息\n这是一条来自项目管理器的测试通知。`,
    },
  };

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(testMessage),
  });

  if (!response.ok) {
    throw new Error(`IM 消息发送失败 (${type}): HTTP ${response.status}`);
  }

  const result = (await response.json()) as Record<string, unknown>;
  // 飞书检查 code
  if (type === 'feishu' && result.code !== 0 && result.code !== undefined) {
    throw new Error(`飞书消息发送失败: ${result.msg || '未知错误'}`);
  }
  // 钉钉检查 errcode
  if (type === 'dingtalk' && result.errcode !== 0 && result.errcode !== undefined) {
    throw new Error(`钉钉消息发送失败: ${result.errmsg || '未知错误'}`);
  }
  // 企业微信检查 errcode
  if (type === 'wechat_work' && result.errcode !== 0 && result.errcode !== undefined) {
    throw new Error(`企业微信消息发送失败: ${result.errmsg || '未知错误'}`);
  }
}

export default router;
