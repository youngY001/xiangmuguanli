import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { authenticate } from '../middleware/auth';
import { hashApiKey } from '../utils/apiKeyCrypto';
import prisma from '../config/database';

const router = Router();

/**
 * 生成 API Key
 * 使用 SHA-256 HMAC（微秒级），替代 bcrypt（50-100ms）
 */
function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const rawKey = 'pm_' + crypto.randomBytes(32).toString('hex');
  const keyHash = hashApiKey(rawKey);
  const keyPrefix = rawKey.substring(0, 7);
  return { rawKey, keyHash, keyPrefix };
}

// 所有路由都需要认证
router.use(authenticate);

/**
 * GET /api/users/me/api-keys
 * 获取当前用户的 API Key 列表（不含完整 key，只返回 keyPrefix）
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const apiKeys = await prisma.apiKey.findMany({
      where: { userId: req.user!.id },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: apiKeys });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '获取API Key列表失败' },
    });
  }
});

/**
 * POST /api/users/me/api-keys
 * 生成新 API Key
 * body: { name: string, expiresAt?: string }
 * 返回完整 key（仅此一次）
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, expiresAt } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: { message: '请提供Key名称' },
      });
      return;
    }

    const { rawKey, keyHash, keyPrefix } = generateApiKey();

    const apiKey = await prisma.apiKey.create({
      data: {
        userId: req.user!.id,
        name: name.trim(),
        keyPrefix,
        keyHash,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
      },
    });

    // 返回完整 key（仅此一次！）
    res.status(201).json({
      success: true,
      data: {
        ...apiKey,
        key: rawKey,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '生成API Key失败' },
    });
  }
});

/**
 * PUT /api/api-keys/:id
 * 更新 API Key（名称、启用/禁用）
 * body: { name?: string, isActive?: boolean }
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { name, isActive } = req.body;

    // 验证 Key 归属
    const existing = await prisma.apiKey.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { message: 'API Key不存在' },
      });
      return;
    }
    if (existing.userId !== req.user!.id) {
      res.status(403).json({
        success: false,
        error: { message: '无权操作此API Key' },
      });
      return;
    }

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) {updateData.name = name;}
    if (isActive !== undefined) {updateData.isActive = isActive;}

    const updated = await prisma.apiKey.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '更新API Key失败' },
    });
  }
});

/**
 * DELETE /api/api-keys/:id
 * 硬删除 API Key
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const existing = await prisma.apiKey.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({
        success: false,
        error: { message: 'API Key不存在' },
      });
      return;
    }
    if (existing.userId !== req.user!.id) {
      res.status(403).json({
        success: false,
        error: { message: '无权操作此API Key' },
      });
      return;
    }

    await prisma.apiKey.delete({ where: { id } });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '删除API Key失败' },
    });
  }
});

export default router;