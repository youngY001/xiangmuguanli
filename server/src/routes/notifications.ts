import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import {
  getNotificationSummary,
  muteNotifications,
  unmuteNotifications,
  getGroupedNotifications,
} from '../services/notificationGroupService';

const router = Router();

router.use(authenticate);

router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '20', unreadOnly, type, grouped } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    if (grouped === 'true') {
      const groups = await getGroupedNotifications(req.user!.id, {
        unreadOnly: unreadOnly === 'true',
      });
      res.json({ success: true, data: groups });
      return;
    }

    const where: Record<string, unknown> = { userId: req.user!.id };

    if (unreadOnly === 'true') {
      where.isRead = false;
    }

    if (type && type !== 'all') {
      where.type = type;
    }

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        skip,
        take: size,
        orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
      }),
      prisma.notification.count({ where }),
    ]);

    const unreadCount = await prisma.notification.count({
      where: { userId: req.user!.id, isRead: false },
    });

    res.json({
      success: true,
      data: notifications,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
      meta: { unreadCount },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取通知列表失败' } });
  }
});

router.put('/:id/read', async (req: Request, res: Response) => {
  try {
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.id as string, userId: req.user!.id },
    });

    if (!notification) {
      res.status(404).json({ success: false, error: { message: '通知不存在' } });
      return;
    }

    const updated = await prisma.notification.update({
      where: { id: req.params.id as string },
      data: { isRead: true },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '标记已读失败' } });
  }
});

router.put('/read-all', async (req: Request, res: Response) => {
  try {
    await prisma.notification.updateMany({
      where: {
        userId: req.user!.id,
        isRead: false,
      },
      data: { isRead: true },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '全部标记已读失败' } });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.id as string, userId: req.user!.id },
    });

    if (!notification) {
      res.status(404).json({ success: false, error: { message: '通知不存在' } });
      return;
    }

    await prisma.notification.delete({
      where: { id: req.params.id as string },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除通知失败' } });
  }
});

router.delete('/', async (req: Request, res: Response) => {
  try {
    const { readOnly } = req.query as Record<string, string>;

    const where: Record<string, unknown> = { userId: req.user!.id };
    if (readOnly === 'true') {
      where.isRead = true;
    }

    await prisma.notification.deleteMany({ where });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '批量删除通知失败' } });
  }
});

router.get('/unread-count', async (req: Request, res: Response) => {
  try {
    const count = await prisma.notification.count({
      where: {
        userId: req.user!.id,
        isRead: false,
      },
    });

    res.json({ success: true, data: count });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取未读数失败' } });
  }
});

router.get('/summary', async (req: Request, res: Response) => {
  try {
    const summary = await getNotificationSummary(req.user!.id);
    res.json({ success: true, data: summary });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取通知摘要失败' } });
  }
});

router.put('/mute', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { type, entityType, entityId, groupId, duration } = req.body;

    if (!duration) {
      res.status(400).json({ success: false, error: { message: 'duration 参数必填' } });
      return;
    }

    const result = await muteNotifications({
      userId,
      type,
      entityType,
      entityId,
      groupId,
      duration,
    });

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '静默通知失败' } });
  }
});

router.put('/unmute', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { type, entityType, entityId, groupId } = req.body;

    const result = await unmuteNotifications({
      userId,
      type,
      entityType,
      entityId,
      groupId,
    });

    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '取消静默失败' } });
  }
});

export default router;
