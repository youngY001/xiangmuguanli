// 集成事件推送服务：任务变更时推送到第三方平台
import prisma from '../config/database';
import logger from '../config/logger';

type ImType = 'wechat_work' | 'feishu' | 'dingtalk' | 'slack';

interface IntegrationPushPayload {
  projectId: string;
  event: string;
  title: string;
  content: string;
  link?: string;
  taskData?: Record<string, unknown>;
}

interface PushLogEntry {
  timestamp: string;
  event: string;
  status: 'success' | 'failure';
  error?: string;
}

// 频率限制：记录每个集成的推送时间戳
const pushRateLimiter = new Map<string, number[]>();
const RATE_LIMIT_WINDOW = 60_000; // 1分钟
const RATE_LIMIT_MAX = 60; // 每分钟最多60条

/**
 * 检查频率限制
 */
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const timestamps = pushRateLimiter.get(key) || [];
  // 清理过期时间戳
  const validTimestamps = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW);
  if (validTimestamps.length >= RATE_LIMIT_MAX) {
    return false; // 超出频率限制
  }
  validTimestamps.push(now);
  pushRateLimiter.set(key, validTimestamps);
  return true;
}

/**
 * 检查事件是否已订阅
 */
function isEventSubscribed(
  integrationConfig: Record<string, unknown>,
  eventType: string,
): boolean {
  const events = integrationConfig.events as Array<{ type: string; enabled: boolean }> | undefined;
  // 如果 events 未配置，默认推送所有事件（向后兼容）
  if (!events || !Array.isArray(events) || events.length === 0) {
    return true;
  }
  const found = events.find((e) => e.type === eventType);
  // 如果找不到该事件配置，默认推送
  if (!found) {
    return true;
  }
  return found.enabled;
}

/**
 * 检查项目筛选
 */
function isProjectFiltered(
  integrationConfig: Record<string, unknown>,
  projectId: string,
): boolean {
  const projectFilter = integrationConfig.projectFilter as string[] | undefined;
  // 如果未配置项目筛选，默认推送所有项目
  if (!projectFilter || !Array.isArray(projectFilter) || projectFilter.length === 0) {
    return true;
  }
  return projectFilter.includes(projectId);
}

/**
 * 记录推送日志（保留最近10条）
 */
async function recordPushLog(
  projectId: string,
  type: string,
  logEntry: PushLogEntry,
): Promise<void> {
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, integrationConfig: true },
    });
    if (!project?.integrationConfig) {
      return;
    }

    const config = project.integrationConfig as Record<string, Record<string, unknown>>;
    const integration = config[type];
    if (!integration) {
      return;
    }

    const logs = (integration.pushLogs as PushLogEntry[]) || [];
    logs.unshift(logEntry);
    // 保留最近10条
    integration.pushLogs = logs.slice(0, 10);
    integration.lastPushAt = logEntry.timestamp;
    integration.lastPushStatus = logEntry.status;

    await prisma.project.update({
      where: { id: projectId },
      data: { integrationConfig: config as any },
    });
  } catch (error) {
    logger.error({ err: error }, '[IntegrationPush] 记录推送日志失败');
  }
}

/**
 * 带重试的 HTTP 推送
 */
async function pushWithRetry(
  type: ImType,
  webhookUrl: string,
  payload: IntegrationPushPayload,
  maxRetries = 3,
): Promise<void> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await pushToIm(type, webhookUrl, payload);
      return; // 成功则直接返回
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxRetries) {
        // 指数退避：1s, 2s, 4s
        const delay = Math.pow(2, attempt - 1) * 1000;
        logger.warn(
          { type, attempt, maxRetries, delay, err: lastError.message },
          '[IntegrationPush] 推送失败，准备重试',
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error('推送失败');
}

/**
 * 当任务状态变更时，推送通知到已配置的 IM 集成
 */
export async function pushTaskEventToIntegrations(payload: IntegrationPushPayload): Promise<void> {
  try {
    const project = await prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { integrationConfig: true },
    });

    if (!project?.integrationConfig) {
      return;
    }

    const config = project.integrationConfig as Record<string, Record<string, unknown>>;
    const imTypes: ImType[] = ['wechat_work', 'feishu', 'dingtalk', 'slack'];

    for (const type of imTypes) {
      const imConfig = config[type];
      if (!imConfig || !imConfig.enabled) {
        continue;
      }

      const webhookUrl = imConfig.webhookUrl as string;
      if (!webhookUrl) {
        continue;
      }

      // 检查事件订阅
      if (!isEventSubscribed(imConfig, payload.event)) {
        continue;
      }

      // 检查项目筛选
      if (!isProjectFiltered(imConfig, payload.projectId)) {
        continue;
      }

      // 检查频率限制
      const rateLimitKey = `${payload.projectId}:${type}`;
      if (!checkRateLimit(rateLimitKey)) {
        logger.warn({ type, projectId: payload.projectId }, '[IntegrationPush] 频率限制，跳过推送');
        continue;
      }

      try {
        await pushWithRetry(type, webhookUrl, payload);
        // 记录成功日志
        await recordPushLog(payload.projectId, type, {
          timestamp: new Date().toISOString(),
          event: payload.event,
          status: 'success',
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : String(error);
        logger.error({ err: error, type }, '[IntegrationPush] 推送失败');
        // 记录失败日志
        await recordPushLog(payload.projectId, type, {
          timestamp: new Date().toISOString(),
          event: payload.event,
          status: 'failure',
          error: errMsg,
        });
      }
    }
  } catch (error) {
    logger.error({ err: error }, '[IntegrationPush] 获取集成配置失败');
  }
}

async function pushToIm(type: ImType, webhookUrl: string, payload: IntegrationPushPayload): Promise<void> {
  const message = buildMessage(type, payload);
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
}

function buildMessage(type: ImType, payload: IntegrationPushPayload): Record<string, unknown> {
  const text = `**项目管理器 - 任务通知**\n> 事件: ${payload.event}\n> 内容: ${payload.title}\n> 详情: ${payload.content}${payload.link ? `\n> [查看详情](${payload.link})` : ''}`;

  switch (type) {
    case 'wechat_work':
      return {
        msgtype: 'markdown',
        markdown: { content: text },
      };
    case 'feishu':
      return {
        msg_type: 'interactive',
        card: {
          header: {
            title: { tag: 'plain_text', content: payload.title },
            template: 'blue',
          },
          elements: [
            {
              tag: 'markdown',
              content: text.replace(/\*\*/g, '**'),
            },
          ],
        },
      };
    case 'dingtalk':
      return {
        msgtype: 'markdown',
        markdown: {
          title: payload.title,
          text,
        },
      };
    case 'slack':
      return {
        text: payload.title,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*${payload.title}*\n${payload.content}`,
            },
          },
        ],
      };
    default:
      return { text };
  }
}
