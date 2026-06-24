import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import { hashApiKey } from '../utils/apiKeyCrypto';

/**
 * API Key 认证中间件
 * 从请求头 X-API-Key 读取 key，使用 SHA-256 HMAC 直接 hash 匹配（O(1)）
 * 可用作独立中间件，也可被 auth.ts 的 authenticate 作为 fallback 调用
 */
export async function apiKeyAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const apiKey = req.headers['x-api-key'] as string | undefined;

    if (!apiKey) {
      res.status(401).json({
        success: false,
        error: { message: '未提供API密钥或认证令牌' },
      });
      return;
    }

    // SHA-256 HMAC 确定性哈希，直接精确匹配，无需循环
    const keyHash = hashApiKey(apiKey);
    const keyPrefix = apiKey.substring(0, 7);

    const matchedApiKey = await prisma.apiKey.findFirst({
      where: {
        isActive: true,
        keyHash,
        keyPrefix: { startsWith: keyPrefix },
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: new Date() } },
        ],
      },
      include: {
        user: true,
      },
    });

    if (!matchedApiKey) {
      res.status(401).json({
        success: false,
        error: { message: '无效的API密钥' },
      });
      return;
    }

    // 更新最后使用时间（异步，不阻塞响应）
    prisma.apiKey
      .update({
        where: { id: matchedApiKey.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {
        // 静默处理更新失败，不影响认证流程
      });

    req.user = matchedApiKey.user;
    next();
  } catch (error) {
    next(error);
  }
}