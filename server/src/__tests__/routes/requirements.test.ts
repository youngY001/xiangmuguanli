/**
 * Requirements API 集成测试
 */

jest.mock('../../config/database', () => {
  const { createPrismaMock } = require('../../test/mocks');
  const mock = createPrismaMock();
  // approvalRecord 不在默认 mock 中，需要手动添加
  mock.approvalRecord = {
    create: jest.fn().mockResolvedValue(undefined),
  };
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

import supertest from 'supertest';
import express from 'express';
import requirementRoutes from '../../routes/requirements';
import { createTestApp } from '../../test/setup';

const prisma = require('../../config/database').default;

function buildApp() {
  const app = createTestApp();
  app.use('/api', requirementRoutes);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ success: false, error: { message: err.message } });
  });
  return app;
}

describe('Requirements API', () => {
  let request: supertest.Agent;

  const mockRequirement = {
    id: 'req-001',
    title: '测试需求',
    description: '测试需求描述',
    priority: 'medium',
    status: 'pending_review',
    storyPoints: 3,
    epicId: null,
    tags: [],
    sortOrder: 0,
    creatorId: 'user-001',
    reviewerId: null,
    projectId: 'proj-001',
    createdAt: new Date(),
    updatedAt: new Date(),
    creator: { id: 'user-001', username: 'admin', avatar: null },
    reviewer: null,
    _count: { tasks: 0 },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const app = buildApp();
    request = supertest(app) as unknown as supertest.Agent;
  });

  describe('GET /api/projects/:projectId/requirements - 获取需求列表', () => {
    it('应该返回需求列表', async () => {
      prisma.requirement.findMany.mockResolvedValue([mockRequirement]);
      prisma.requirement.count.mockResolvedValue(1);

      const res = await request.get('/api/projects/proj-001/requirements');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('应该支持分页参数', async () => {
      prisma.requirement.findMany.mockResolvedValue([]);
      prisma.requirement.count.mockResolvedValue(0);

      const res = await request.get('/api/projects/proj-001/requirements?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.total).toBe(0);
    });

    it('应该支持状态筛选', async () => {
      prisma.requirement.findMany.mockResolvedValue([]);
      prisma.requirement.count.mockResolvedValue(0);

      const res = await request.get('/api/projects/proj-001/requirements?status=pending_review');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('POST /api/projects/:projectId/requirements - 创建需求', () => {
    it('应该成功创建需求', async () => {
      prisma.project.findUnique.mockResolvedValue({
        id: 'proj-001',
        members: [],
      });
      prisma.requirement.create.mockResolvedValue(mockRequirement);

      const res = await request.post('/api/projects/proj-001/requirements').send({
        title: '测试需求',
        description: '测试需求描述',
        priority: 'medium',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('测试需求');
    });

    it('缺少需求标题时应返回 400', async () => {
      const res = await request.post('/api/projects/proj-001/requirements').send({
        description: '没有标题',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/requirements/:id - 获取需求详情', () => {
    it('应该返回需求详情', async () => {
      prisma.requirement.findFirst.mockResolvedValue({
        ...mockRequirement,
        epic: null,
        tasks: [],
        project: { id: 'proj-001', name: '测试项目' },
      });

      const res = await request.get('/api/requirements/req-001');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('req-001');
    });

    it('需求不存在时应返回 404', async () => {
      prisma.requirement.findFirst.mockResolvedValue(null);

      const res = await request.get('/api/requirements/nonexistent');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('PUT /api/requirements/:id - 更新需求', () => {
    it('应该成功更新需求', async () => {
      prisma.requirement.update.mockResolvedValue({
        ...mockRequirement,
        title: '更新需求',
        projectId: 'proj-001',
      });

      const res = await request.put('/api/requirements/req-001').send({
        title: '更新需求',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('应该支持更新状态', async () => {
      prisma.requirement.update.mockResolvedValue({
        ...mockRequirement,
        status: 'approved',
        projectId: 'proj-001',
      });

      const res = await request.put('/api/requirements/req-001').send({
        status: 'approved',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('DELETE /api/requirements/:id - 删除需求', () => {
    it('应该软删除需求', async () => {
      prisma.requirement.findUnique.mockResolvedValue({ title: '测试需求', projectId: 'proj-001' });
      prisma.requirement.update.mockResolvedValue({ ...mockRequirement, deletedAt: new Date() });

      const res = await request.delete('/api/requirements/req-001');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});
