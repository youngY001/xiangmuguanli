/**
 * 任务 API 集成测试
 */

// ---- Mock 依赖模块 ----
jest.mock('../../config/database', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createPrismaMock } = require('../../test/mocks');
  return { __esModule: true, default: createPrismaMock() };
});
jest.mock('../../services/socketService');
jest.mock('../../services/auditService');
jest.mock('../../services/emailService');
jest.mock('../../services/notificationPreferenceService');
jest.mock('../../utils/mentionParser', () => ({
  extractMentions: jest.fn(() => []),
}));
jest.mock('../../utils/defaultWorkflow', () => ({
  ensureDefaultWorkflow: jest.fn(),
  DEFAULT_STATUSES: {
    todo: '待办',
    in_progress: '进行中',
    done: '已完成',
    blocked: '已阻塞',
    review: '审核中',
  },
}));
jest.mock('../../config/env', () => ({
  env: { jwtSecret: 'test-secret-key-for-jest', jwtExpiresIn: '7d' },
}));
jest.mock('../../middleware/authorize', () => ({
  authorize: () => (_req: any, _res: any, next: any) => next(),
}));

import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import express from 'express';
import taskRoutes from '../../routes/tasks';
import { createTestApp, TEST_JWT_SECRET } from '../../test/setup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prisma = require('../../config/database').default;

function authToken(userId = 'user-001') {
  return `Bearer ${jwt.sign({ userId }, TEST_JWT_SECRET)}`;
}

function buildApp() {
  const app = createTestApp();
  app.use('/api', taskRoutes);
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

const mockUser = {
  id: 'user-001',
  email: 'test@example.com',
  username: 'testuser',
  role: 'developer',
  avatar: null,
};

const mockTask = {
  id: 'task-001',
  title: '测试任务',
  description: '任务描述',
  status: 'todo',
  priority: 'P2',
  projectId: 'proj-001',
  startDate: null,
  endDate: null,
  estimatedHours: null,
  actualHours: null,
  progress: 0,
  parentId: null,
  requirementId: null,
  milestoneId: null,
  sprintId: null,
  storyPoints: null,
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  assignees: [],
  children: [],
  tags: [],
  _count: { comments: 0 },
};

describe('Tasks API', () => {
  let request: supertest.Agent;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue(mockUser);
    const app = buildApp();
    request = supertest(app) as unknown as supertest.Agent;
  });

  // ============================================================
  // GET /api/projects/:projectId/tasks
  // ============================================================
  describe('GET /api/projects/:projectId/tasks', () => {
    it('应该返回任务列表和分页信息', async () => {
      prisma.task.findMany.mockResolvedValue([mockTask]);
      prisma.task.count.mockResolvedValue(1);

      const res = await request
        .get('/api/projects/proj-001/tasks')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe('测试任务');
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.total).toBe(1);
      expect(res.body.pagination.page).toBe(1);
    });

    it('支持 status 筛选参数', async () => {
      prisma.task.findMany.mockResolvedValue([]);
      prisma.task.count.mockResolvedValue(0);

      const res = await request
        .get('/api/projects/proj-001/tasks?status=todo')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      const findManyCall = prisma.task.findMany.mock.calls[0][0];
      expect(findManyCall.where.status).toBe('todo');
    });
  });

  // ============================================================
  // POST /api/projects/:projectId/tasks
  // ============================================================
  describe('POST /api/projects/:projectId/tasks', () => {
    it('应该成功创建任务', async () => {
      prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          task: { create: jest.fn().mockResolvedValue({ ...mockTask, id: 'task-new' }) },
          taskAssignee: { createMany: jest.fn() },
        };
        return fn(mockTx);
      });
      prisma.task.findUnique.mockResolvedValue({
        ...mockTask,
        id: 'task-new',
        title: '新任务',
        assignees: [],
        children: [],
        _count: { comments: 0 },
      });

      const res = await request
        .post('/api/projects/proj-001/tasks')
        .set('Authorization', authToken())
        .send({
          title: '新任务',
          priority: 'P1',
          assigneeIds: ['user-002'],
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('新任务');
    });

    it('缺少标题时应返回 400', async () => {
      const res = await request
        .post('/api/projects/proj-001/tasks')
        .set('Authorization', authToken())
        .send({ priority: 'P1' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('必填');
    });
  });

  // ============================================================
  // PUT /api/tasks/:id
  // ============================================================
  describe('PUT /api/tasks/:id', () => {
    it('应该成功更新任务状态', async () => {
      prisma.task.findUnique
        .mockResolvedValueOnce({ ...mockTask, title: '测试任务', projectId: 'proj-001', status: 'todo' })
        .mockResolvedValueOnce({ ...mockTask, status: 'in_progress' });

      prisma.taskAssignee.findMany.mockResolvedValue([]);

      prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          task: { update: jest.fn().mockResolvedValue({ ...mockTask, status: 'in_progress' }) },
          taskAssignee: {
            deleteMany: jest.fn(),
            createMany: jest.fn(),
          },
        };
        return fn(mockTx);
      });

      const res = await request
        .put('/api/tasks/task-001')
        .set('Authorization', authToken())
        .send({ status: 'in_progress' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // ============================================================
  // DELETE /api/tasks/:id
  // ============================================================
  describe('DELETE /api/tasks/:id', () => {
    it('应该成功软删除任务', async () => {
      prisma.task.findUnique.mockResolvedValue({
        ...mockTask,
        title: '待删除任务',
        projectId: 'proj-001',
      });
      prisma.task.update.mockResolvedValue({ ...mockTask, deletedAt: new Date() });

      const res = await request
        .delete('/api/tasks/task-001')
        .set('Authorization', authToken());

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeNull();
    });
  });

  // ============================================================
  // PATCH /api/tasks/batch-update
  // ============================================================
  describe('PATCH /api/tasks/batch-update', () => {
    it('应该成功批量更新任务状态', async () => {
      prisma.task.findMany
        .mockResolvedValueOnce([
          { id: 'task-001', projectId: 'proj-001', status: 'todo' },
          { id: 'task-002', projectId: 'proj-001', status: 'todo' },
        ])
        .mockResolvedValueOnce([
          { id: 'task-001', title: '任务1', projectId: 'proj-001' },
          { id: 'task-002', title: '任务2', projectId: 'proj-001' },
        ]);

      prisma.workflow.findFirst.mockResolvedValue(null);

      prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
        const mockTx = {
          task: { updateMany: jest.fn() },
          taskAssignee: {
            deleteMany: jest.fn(),
            createMany: jest.fn(),
          },
        };
        return fn(mockTx);
      });

      const res = await request
        .patch('/api/tasks/batch-update')
        .set('Authorization', authToken())
        .send({
          taskIds: ['task-001', 'task-002'],
          data: { status: 'in_progress' },
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.updatedCount).toBe(2);
    });

    it('taskIds 为空时应返回 400', async () => {
      const res = await request
        .patch('/api/tasks/batch-update')
        .set('Authorization', authToken())
        .send({ taskIds: [], data: { status: 'done' } });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });
});