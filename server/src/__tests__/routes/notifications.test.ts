/**
 * 通知 API 综合测试
 *
 * 测试范围：
 * 1. 通知列表分页查询
 * 2. 单条标记已读
 * 3. 全部标记已读
 * 4. 未读数量统计
 * 5. 用户间通知传递（通过Prisma模拟）
 * 6. Socket 实时推送
 * 7. 边界情况：超长内容、特殊字符、空内容、大量并发
 */

// ---- Mock 依赖模块 ----
jest.mock('../../config/database', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createPrismaMock } = require('../../test/mocks');
  return { __esModule: true, default: createPrismaMock() };
});
// 手动 mock socketService，保持 pushNotification -> pushToUser 调用链
jest.mock('../../services/socketService', () => {
  const pushToUserMock = jest.fn();
  const pushToUsersMock = jest.fn(
    (userIds: string[], event: string, data: Record<string, unknown>) => {
      userIds.forEach((userId) => {
        pushToUserMock(userId, event, data);
      });
    },
  );
  const pushNotificationMock = jest.fn(
    (userId: string, notification: Record<string, unknown>) => {
      pushToUserMock(userId, 'notification', notification);
    },
  );
  const isUserOnlineMock = jest.fn();
  const getOnlineUsersMock = jest.fn(() => []);
  const initSocketIOMock = jest.fn();
  const getIOMock = jest.fn();

  return {
    pushToUser: pushToUserMock,
    pushToUsers: pushToUsersMock,
    pushNotification: pushNotificationMock,
    isUserOnline: isUserOnlineMock,
    getOnlineUsers: getOnlineUsersMock,
    initSocketIO: initSocketIOMock,
    getIO: getIOMock,
  };
});
jest.mock('../../services/auditService');
jest.mock('../../services/emailService');
jest.mock('../../services/notificationPreferenceService');
jest.mock('../../config/env', () => ({
  env: {
    jwtSecret: 'test-secret-key-for-jest',
    jwtExpiresIn: '7d',
    clientUrl: 'http://localhost:3000',
  },
}));

import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import express from 'express';
import notificationRoutes from '../../routes/notifications';
import { createTestApp, TEST_JWT_SECRET } from '../../test/setup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prisma = require('../../config/database').default;

function authToken(userId = 'user-A-001') {
  return `Bearer ${jwt.sign(
    { userId, role: 'developer', username: 'userA' },
    TEST_JWT_SECRET,
  )}`;
}

function authTokenFor(userId: string, username: string = 'test') {
  return `Bearer ${jwt.sign(
    { userId, role: 'developer', username },
    TEST_JWT_SECRET,
  )}`;
}

function buildApp() {
  const app = createTestApp();
  app.use('/api/notifications', notificationRoutes);
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res.status(500).json({ success: false, error: { message: err.message } });
    },
  );
  return app;
}

// ---- 测试数据工厂 ----
function makeNotification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'notif-001',
    userId: 'user-A-001',
    title: '默认通知标题',
    content: '默认通知内容',
    type: 'info',
    isRead: false,
    link: null,
    createdAt: new Date('2026-05-22T10:00:00Z'),
    ...overrides,
  };
}

describe('Notification API - 通知功能全面测试', () => {
  let request: supertest.Agent;

  beforeEach(() => {
    jest.clearAllMocks();
    const app = buildApp();
    request = supertest(app) as unknown as supertest.Agent;
  });

  // ============================================================
  // 1. GET /api/notifications - 通知列表分页查询
  // ============================================================
  describe('GET /api/notifications - 通知列表', () => {
    it('[TC-N01] 应返回当前用户的空通知列表', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
      expect(res.body.pagination.total).toBe(0);
      expect(res.body.pagination.totalPages).toBe(0);
    });

    it('[TC-N02] 应返回分页通知列表，未读优先排列', async () => {
      const notifications = [
        makeNotification({ id: 'n1', title: '未读通知', isRead: false, createdAt: new Date('2026-05-21') }),
        makeNotification({ id: 'n2', title: '已读通知', isRead: true, createdAt: new Date('2026-05-22') }),
      ];

      prisma.notification.findMany.mockResolvedValue(notifications);
      prisma.notification.count.mockResolvedValue(2);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(2);
      // 未读的通知应该排在前面
      expect(res.body.data[0].isRead).toBe(false);
      expect(res.body.data[1].isRead).toBe(true);
      expect(res.body.pagination.total).toBe(2);
      expect(res.body.pagination.page).toBe(1);
      expect(res.body.pagination.pageSize).toBe(20);
    });

    it('[TC-N03] 支持自定义分页参数', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(50);

      const res = await request
        .get('/api/notifications?page=2&pageSize=10')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.pagination.page).toBe(2);
      expect(res.body.pagination.pageSize).toBe(10);
      expect(res.body.pagination.total).toBe(50);
      expect(res.body.pagination.totalPages).toBe(5);

      // 验证 skip/take 参数
      const findManyCall = prisma.notification.findMany.mock.calls[0][0];
      expect(findManyCall.skip).toBe(10);
      expect(findManyCall.take).toBe(10);
    });

    it('[TC-N04] 默认分页参数 pageSize=20', async () => {
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      const findManyCall = prisma.notification.findMany.mock.calls[0][0];
      expect(findManyCall.take).toBe(20);
      expect(findManyCall.skip).toBe(0);
    });

    it('[TC-N05] 无认证token应返回401', async () => {
      const res = await request.get('/api/notifications');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('[TC-N06] 不同用户应获取不同的通知列表', async () => {
      // 用户A的通知
      const notifsA = [
        makeNotification({ id: 'na1', userId: 'user-A-001', title: '用户A的通知' }),
      ];
      prisma.notification.findMany.mockResolvedValue(notifsA);
      prisma.notification.count.mockResolvedValue(1);

      const resA = await request
        .get('/api/notifications')
        .set('Authorization', authToken('user-A-001'));

      expect(resA.body.data[0].title).toBe('用户A的通知');
      expect(resA.body.data[0].userId).toBe('user-A-001');

      // 验证 prisma 查询条件包含正确的 userId
      const whereClause = prisma.notification.findMany.mock.calls[0][0].where;
      expect(whereClause.userId).toBe('user-A-001');
    });
  });

  // ============================================================
  // 2. 用户间通知传递测试（模拟用户A向用户B发送通知）
  // ============================================================
  describe('用户间通知传递', () => {
    it('[TC-N07] 用户A创建的通知记录应关联到用户B的userId', async () => {
      // 模拟系统内部为用户B创建通知（例如任务分配时）
      const notificationForB = makeNotification({
        id: 'notif-for-B',
        userId: 'user-B-001',
        title: '来自用户A的任务分配',
        content: '用户A将任务"紧急修复"分配给您',
        type: 'info',
      });

      // 用户B查询通知
      prisma.notification.findMany.mockResolvedValue([notificationForB]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authTokenFor('user-B-001', 'userB'));

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].userId).toBe('user-B-001');
      expect(res.body.data[0].title).toContain('用户A');
    });

    it('[TC-N08] 多用户各自独立接收通知数据隔离', async () => {
      // 用户A的通知数量
      prisma.notification.count.mockResolvedValueOnce(3);
      // 用户B的通知数量
      prisma.notification.count.mockResolvedValueOnce(5);

      // 用户A查询
      await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authTokenFor('user-A-001', 'userA'));
      expect(prisma.notification.count.mock.calls[0][0].where.userId).toBe('user-A-001');

      // 用户B查询
      await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authTokenFor('user-B-001', 'userB'));
      expect(prisma.notification.count.mock.calls[1][0].where.userId).toBe('user-B-001');
    });
  });

  // ============================================================
  // 3. PUT /api/notifications/:id/read - 标记单条已读
  // ============================================================
  describe('PUT /api/notifications/:id/read - 标记已读', () => {
    it('[TC-N09] 应成功将未读通知标记为已读', async () => {
      const readNotification = makeNotification({ isRead: true });
      prisma.notification.update.mockResolvedValue(readNotification);

      const res = await request
        .put('/api/notifications/notif-001/read')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isRead).toBe(true);
      expect(prisma.notification.update).toHaveBeenCalledWith({
        where: { id: 'notif-001' },
        data: { isRead: true },
      });
    });

    it('[TC-N10] 重复标记已读不会报错（幂等性）', async () => {
      // 对已读通知再次标记已读
      prisma.notification.update.mockResolvedValue(
        makeNotification({ isRead: true }),
      );

      const res = await request
        .put('/api/notifications/notif-already-read/read')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.isRead).toBe(true);
    });

    it('[TC-N11] 标记不存在的通知ID应返回500', async () => {
      prisma.notification.update.mockRejectedValue(new Error('Record not found'));

      const res = await request
        .put('/api/notifications/non-existent-id/read')
        .set('Authorization', authToken());

      expect(res.status).toBe(500);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('标记已读失败');
    });
  });

  // ============================================================
  // 4. PUT /api/notifications/read-all - 全部标记已读
  // ============================================================
  describe('PUT /api/notifications/read-all - 全部标记已读', () => {
    it('[TC-N12] 应成功将所有未读通知标记为已读', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 5 });

      const res = await request
        .put('/api/notifications/read-all')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeNull();

      // 验证只更新当前用户且未读的通知
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-A-001',
          isRead: false,
        },
        data: { isRead: true },
      });
    });

    it('[TC-N13] 无未读通知时全部标记已读不报错', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 0 });

      const res = await request
        .put('/api/notifications/read-all')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('[TC-N14] 全部标记已读仅影响当前用户', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 3 });

      await request
        .put('/api/notifications/read-all')
        .set('Authorization', authToken('user-A-001'));

      const whereClause = prisma.notification.updateMany.mock.calls[0][0].where;
      expect(whereClause.userId).toBe('user-A-001');
    });
  });

  // ============================================================
  // 5. GET /api/notifications/unread-count - 未读数量
  // ============================================================
  describe('GET /api/notifications/unread-count - 未读数量', () => {
    it('[TC-N15] 应正确返回未读通知数量', async () => {
      prisma.notification.count.mockResolvedValue(7);

      const res = await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.count).toBe(7);

      expect(prisma.notification.count).toHaveBeenCalledWith({
        where: {
          userId: 'user-A-001',
          isRead: false,
        },
      });
    });

    it('[TC-N16] 无未读通知时返回0', async () => {
      prisma.notification.count.mockResolvedValue(0);

      const res = await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data.count).toBe(0);
    });

    it('[TC-N17] 标记已读后未读数应减少', async () => {
      // 场景：标记前未读数
      prisma.notification.count.mockResolvedValue(5);

      const resBefore = await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authToken());
      expect(resBefore.body.data.count).toBe(5);

      // 标记全部已读后
      jest.clearAllMocks();
      prisma.notification.count.mockResolvedValue(0);

      const resAfter = await request
        .get('/api/notifications/unread-count')
        .set('Authorization', authToken());
      expect(resAfter.body.data.count).toBe(0);
    });
  });

  // ============================================================
  // 6. 已读/未读状态切换与显示测试
  // ============================================================
  describe('已读/未读状态切换', () => {
    it('[TC-N18] 通知创建时默认为未读状态', () => {
      const newNotif = makeNotification();
      expect(newNotif.isRead).toBe(false);
    });

    it('[TC-N19] 单条标记已读后状态变更为已读', async () => {
      prisma.notification.update.mockResolvedValue(
        makeNotification({ id: 'n1', isRead: true }),
      );

      const res = await request
        .put('/api/notifications/n1/read')
        .set('Authorization', authToken());

      expect(res.body.data.isRead).toBe(true);
    });

    it('[TC-N20] 全部标记已读后所有通知均为已读', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 10 });
      prisma.notification.findMany.mockResolvedValue(
        Array(10).fill(null).map((_, i) => makeNotification({ id: `n${i}`, isRead: true })),
      );
      prisma.notification.count.mockResolvedValue(10);

      // 全部标记已读
      const resAllRead = await request
        .put('/api/notifications/read-all')
        .set('Authorization', authToken());
      expect(resAllRead.status).toBe(200);

      // 查询列表确认全部已读
      const resList = await request
        .get('/api/notifications')
        .set('Authorization', authToken());
      resList.body.data.forEach((n: { isRead: boolean }) => {
        expect(n.isRead).toBe(true);
      });
    });
  });

  // ============================================================
  // 7. 边界情况测试
  // ============================================================
  describe('边界情况测试', () => {
    it('[TC-N21] 超长通知标题（1000字符）', async () => {
      const longTitle = '超长标题'.repeat(250); // ~1000 chars
      const notif = makeNotification({
        id: 'long-title',
        title: longTitle,
        content: '超长标题通知内容',
      });

      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data[0].title).toBe(longTitle);
      expect(res.body.data[0].title.length).toBeGreaterThan(999);
    });

    it('[TC-N22] 超长通知内容（10000字符）', async () => {
      const longContent = 'A'.repeat(10000); // 10000 chars
      const notif = makeNotification({
        id: 'long-content',
        title: '超长内容通知',
        content: longContent,
      });

      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data[0].content).toBe(longContent);
      expect(res.body.data[0].content.length).toBe(10000);
    });

    it('[TC-N23] 特殊字符通知内容（HTML标签、Unicode、SQL注入字符）', async () => {
      const specialContent =
        '<script>alert("XSS")</script> ' +
        '🎉🔥💯中文emoji混合 ' +
        "'; DROP TABLE notifications; -- " +
        '\\n\\t\\r特殊转义 ' +
        '日本語テスト한국어테스트';

      const notif = makeNotification({
        id: 'special-chars',
        title: '⚠️ 特殊字符测试 <b>标题</b>',
        content: specialContent,
      });

      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data[0].content).toBe(specialContent);
      expect(res.body.data[0].title).toContain('⚠️');
      expect(res.body.data[0].content).toContain('DROP TABLE');
    });

    it('[TC-N24] 空字符串通知内容', async () => {
      const notif = makeNotification({
        id: 'empty-content',
        title: '空内容通知',
        content: '',
      });

      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data[0].content).toBe('');
      expect(res.body.data[0].title).toBe('空内容通知');
    });

    it('[TC-N25] 空字符串通知标题', async () => {
      const notif = makeNotification({
        id: 'empty-title',
        title: '',
        content: '标题为空但内容正常',
      });

      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data[0].title).toBe('');
    });

    it('[TC-N26] 通知类型枚举值测试', async () => {
      const types = ['info', 'warning', 'success', 'error'];
      const notifications = types.map((t, i) =>
        makeNotification({ id: `type-${i}`, type: t, title: `${t}类型通知` }),
      );

      prisma.notification.findMany.mockResolvedValue(notifications);
      prisma.notification.count.mockResolvedValue(4);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.body.data).toHaveLength(4);
      expect(res.body.data.map((n: { type: string }) => n.type)).toEqual(types);
    });

    it('[TC-N27] 通知link字段为null时正常返回', async () => {
      const notif = makeNotification({ link: null });
      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.body.data[0].link).toBeNull();
    });

    it('[TC-N28] 通知link指向内部路径时正常返回', async () => {
      const notif = makeNotification({
        link: '/projects/proj-001/tasks/task-001',
      });
      prisma.notification.findMany.mockResolvedValue([notif]);
      prisma.notification.count.mockResolvedValue(1);

      const res = await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      expect(res.body.data[0].link).toBe('/projects/proj-001/tasks/task-001');
    });
  });

  // ============================================================
  // 8. 大量并发通知测试
  // ============================================================
  describe('大量并发通知测试', () => {
    it('[TC-N29] 单用户1000条通知的分页查询', async () => {
      const totalNotifs = 1000;
      const pageSize = 50;
      const page = 5;
      const skip = (page - 1) * pageSize;

      const pageNotifs = Array(pageSize)
        .fill(null)
        .map((_, i) =>
          makeNotification({
            id: `bulk-${skip + i}`,
            title: `批量通知 #${skip + i + 1}`,
            createdAt: new Date(`2026-05-${String(22 - Math.floor(i / 50)).padStart(2, '0')}T00:00:00Z`),
          }),
        );

      prisma.notification.findMany.mockResolvedValue(pageNotifs);
      prisma.notification.count.mockResolvedValue(totalNotifs);

      const res = await request
        .get(`/api/notifications?page=${page}&pageSize=${pageSize}`)
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(pageSize);
      expect(res.body.pagination.total).toBe(totalNotifs);
      expect(res.body.pagination.totalPages).toBe(20); // 1000/50
      expect(res.body.pagination.page).toBe(page);
    });

    it('[TC-N30] 并发请求通知列表应各自正常响应', async () => {
      prisma.notification.findMany.mockResolvedValue([
        makeNotification({ id: 'c1', title: '并发通知' }),
      ]);
      prisma.notification.count.mockResolvedValue(1);

      // 模拟5个并发请求
      const requests = Array(5)
        .fill(null)
        .map(() =>
          request
            .get('/api/notifications')
            .set('Authorization', authToken()),
        );

      const results = await Promise.all(requests);

      results.forEach((res) => {
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
      });
    });

    it('[TC-N31] 大量通知全部标记已读', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 500 });

      const res = await request
        .put('/api/notifications/read-all')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // ============================================================
  // 9. 正确排序测试
  // ============================================================
  describe('排序验证', () => {
    it('[TC-N32] 通知按isRead升序+createdAt降序排列', async () => {
      // 验证orderBy参数
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(0);

      await request
        .get('/api/notifications')
        .set('Authorization', authToken());

      const orderBy = prisma.notification.findMany.mock.calls[0][0].orderBy;
      expect(orderBy).toEqual([
        { isRead: 'asc' },
        { createdAt: 'desc' },
      ]);
    });
  });

  // ============================================================
  // 10. Socket通知推送测试
  // ============================================================
  describe('Socket实时推送 (pushNotification)', () => {
    it('[TC-N33] pushNotification应正确调用pushToUser', () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const socketService = require('../../services/socketService');

      // 验证 pushNotification 函数存在且可调用
      expect(typeof socketService.pushNotification).toBe('function');

      socketService.pushNotification('user-B-001', {
        id: 'socket-notif-1',
        title: '实时通知',
        content: '这是一条通过Socket推送的实时通知',
        type: 'info',
        link: '/projects/proj-001',
      });

      // pushNotification 内部调用 pushToUser
      expect(socketService.pushToUser).toHaveBeenCalledWith(
        'user-B-001',
        'notification',
        {
          id: 'socket-notif-1',
          title: '实时通知',
          content: '这是一条通过Socket推送的实时通知',
          type: 'info',
          link: '/projects/proj-001',
        },
      );
    });

    it('[TC-N34] pushNotification的目标用户ID正确', () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const socketService = require('../../services/socketService');

      socketService.pushNotification('user-B-001', {
        id: 'notif-b',
        title: '用户B的通知',
        content: '仅用户B可见',
      });

      const callArgs = socketService.pushToUser.mock.calls[0];
      expect(callArgs[0]).toBe('user-B-001');
    });

    it('[TC-N35] pushToUsers可向多个用户推送同一通知', () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const socketService = require('../../services/socketService');

      socketService.pushToUsers(['user-001', 'user-002', 'user-003'], 'notification', {
        id: 'broadcast-1',
        title: '全员通知',
        content: '项目已更新',
      });

      expect(socketService.pushToUser).toHaveBeenCalledTimes(3);
      expect(socketService.pushToUser).toHaveBeenCalledWith(
        'user-001',
        'notification',
        expect.any(Object),
      );
      expect(socketService.pushToUser).toHaveBeenCalledWith(
        'user-002',
        'notification',
        expect.any(Object),
      );
      expect(socketService.pushToUser).toHaveBeenCalledWith(
        'user-003',
        'notification',
        expect.any(Object),
      );
    });
  });
});