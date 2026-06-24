/**
 * Projects API 集成测试
 */

jest.mock('../../config/database', () => {
  const { createPrismaMock } = require('../../test/mocks');
  const mock = createPrismaMock();
  mock.projectMember = {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
    deleteMany: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };
  mock.memberRole = {
    findMany: jest.fn().mockResolvedValue([]),
  };
  mock.customRole = {
    findUnique: jest.fn(),
  };
  // task.groupBy 不在默认 mock 中，需要手动添加
  mock.task.groupBy = jest.fn().mockResolvedValue([]);
  return { __esModule: true, default: mock };
});
jest.mock('../../services/socketService');
jest.mock('../../services/auditService');
jest.mock('../../services/emailService');
jest.mock('../../services/notificationPreferenceService');
jest.mock('../../middleware/auth', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    req.user = { id: 'user-001', role: 'admin', username: 'admin', email: 'admin@test.com' };
    next();
  },
}));
jest.mock('../../middleware/authorize', () => ({
  authorize: () => (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../config/env', () => ({
  env: {
    jwtSecret: 'test-secret-key-for-jest',
    jwtExpiresIn: '7d',
    clientUrl: 'http://localhost:3000',
  },
}));
jest.mock('../../utils/defaultWorkflow', () => ({
  ensureDefaultWorkflow: jest.fn().mockResolvedValue(undefined),
}));

import supertest from 'supertest';
import express from 'express';
import projectRoutes from '../../routes/projects';
import { createTestApp } from '../../test/setup';

const prisma = require('../../config/database').default;

function buildApp() {
  const app = createTestApp();
  app.use('/api/projects', projectRoutes);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ success: false, error: { message: err.message } });
  });
  return app;
}

describe('Projects API - /api/projects', () => {
  let request: supertest.Agent;

  const mockProject = {
    id: 'proj-001',
    name: '测试项目',
    description: '测试项目描述',
    status: 'active',
    startDate: '2024-01-01',
    endDate: '2024-12-31',
    progress: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    members: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const app = buildApp();
    request = supertest(app) as unknown as supertest.Agent;
  });

  describe('GET /api/projects', () => {
    it('应该返回项目列表', async () => {
      prisma.project.findMany.mockResolvedValue([mockProject]);
      prisma.project.count.mockResolvedValue(1);

      const res = await request.get('/api/projects');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('应该支持分页参数', async () => {
      prisma.project.findMany.mockResolvedValue([]);
      prisma.project.count.mockResolvedValue(0);

      const res = await request.get('/api/projects?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.total).toBe(0);
    });
  });

  describe('POST /api/projects', () => {
    it('应该成功创建项目', async () => {
      // $transaction 需要执行回调，将 prisma 自身传入作为 tx
      prisma.$transaction.mockImplementation(async (cb: Function) => cb(prisma));
      prisma.project.create.mockResolvedValue(mockProject);

      const res = await request.post('/api/projects').send({
        name: '测试项目',
        description: '测试项目描述',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('测试项目');
    });

    it('缺少项目名称时应返回 400', async () => {
      const res = await request.post('/api/projects').send({
        description: '没有名称',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/projects/:id', () => {
    it('应该返回项目详情', async () => {
      prisma.project.findFirst.mockResolvedValue({
        ...mockProject,
        _count: { requirements: 0, tasks: 0, milestones: 0, wikiPages: 0 },
      });
      prisma.task.groupBy.mockResolvedValue([]);
      prisma.task.count.mockResolvedValue(0);

      const res = await request.get('/api/projects/proj-001');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('proj-001');
    });

    it('项目不存在时应返回 404', async () => {
      prisma.project.findFirst.mockResolvedValue(null);

      const res = await request.get('/api/projects/nonexistent');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('PUT /api/projects/:id', () => {
    it('应该成功更新项目', async () => {
      prisma.project.update.mockResolvedValue({ ...mockProject, name: '更新项目' });

      const res = await request.put('/api/projects/proj-001').send({
        name: '更新项目',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('无效状态值时应返回 400', async () => {
      const res = await request.put('/api/projects/proj-001').send({
        status: 'invalid_status',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('DELETE /api/projects/:id', () => {
    it('应该软删除项目', async () => {
      prisma.project.findUnique.mockResolvedValue({ name: '测试项目' });
      prisma.project.update.mockResolvedValue({ ...mockProject, deletedAt: new Date() });

      const res = await request.delete('/api/projects/proj-001');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});
