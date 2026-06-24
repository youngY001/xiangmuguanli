import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { User } from '@prisma/client';
import prisma from '../config/database';
import { env } from '../config/env';
import { hashApiKey } from '../utils/apiKeyCrypto';

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    // 如果没有 Bearer token，尝试 API Key 认证
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      await tryApiKeyAuth(req, res, next);
      return;
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      await tryApiKeyAuth(req, res, next);
      return;
    }

    // JWT 验证 - payload 已包含 userId/role/username，无需查数据库
    type JwtPayload = { userId: string; role: string; username: string };
    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    } catch {
      // JWT 验证失败，尝试 API Key fallback
      await tryApiKeyAuth(req, res, next);
      return;
    }

    // 直接从 JWT claims 构建 req.user，跳过数据库查询
    // 仅在需要完整 User 信息时由调用方自行查询
    req.user = {
      id: decoded.userId,
      role: decoded.role ?? 'developer',
      username: decoded.username ?? '',
      email: '',
      password: '',
      avatar: null,
      notificationPreferences: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as User;

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * 尝试通过 API Key 认证（作为 fallback）
 * 使用 SHA-256 HMAC 替代 bcrypt，查找为 O(1)（直接 hash 匹配），不再循环比较
 */
async function tryApiKeyAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey = req.headers['x-api-key'] as string | undefined;

  if (!apiKey) {
    res.status(401).json({
      success: false,
      error: { message: '未提供认证令牌或API密钥' },
    });
    return;
  }

  try {
    const keyHash = hashApiKey(apiKey);
    // SHA-256 是确定性的，直接按 hash 精确查找，O(1) 无循环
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
        error: { message: '认证令牌无效或已过期' },
      });
      return;
    }

    // 更新最后使用时间（异步，不阻塞响应）
    prisma.apiKey
      .update({
        where: { id: matchedApiKey.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});

    req.user = matchedApiKey.user;
    next();
  } catch {
    res.status(401).json({
      success: false,
      error: { message: '认证令牌无效或已过期' },
    });
  }
}