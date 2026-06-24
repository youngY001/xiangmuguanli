import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

// 默认通知偏好
const DEFAULT_PREFERENCES = {
  taskAssigned: true,
  taskUpdated: true,
  commentAdded: true,
  requirementReviewed: true,
  mention: true,
  reportGenerated: true,
  emailTaskAssigned: false,
  emailCommentAdded: false,
};

// GET /api/users/me/preferences - 获取当前用户偏好
router.get('/users/me/preferences', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { notificationPreferences: true },
    });

    const preferences = (user?.notificationPreferences as Record<string, boolean>) || DEFAULT_PREFERENCES;

    res.json({ success: true, data: preferences });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取通知偏好失败' } });
  }
});

// PUT /api/users/me/preferences - 更新偏好
router.put('/users/me/preferences', async (req: Request, res: Response) => {
  try {
    const preferences = req.body;

    if (typeof preferences !== 'object' || Array.isArray(preferences)) {
      res.status(400).json({ success: false, error: { message: '偏好数据格式无效' } });
      return;
    }

    // 合并默认值，确保缺失的 key 保持默认值
    const mergedPreferences = {
      ...DEFAULT_PREFERENCES,
      ...preferences,
    };

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { notificationPreferences: mergedPreferences },
      select: { id: true, notificationPreferences: true },
    });

    res.json({ success: true, data: user.notificationPreferences });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新通知偏好失败' } });
  }
});

export default router;