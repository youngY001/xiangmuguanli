/**
 * 认证 API 集成测试
 *
 * 使用 jest.mock 模拟 prisma 数据库层，不依赖真实数据库。
 */

// ---- Mock 依赖模块（必须在 import 路由之前） ----
jest.mock('../../config/database', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createPrismaMock } = require('../../test/mocks');
  return { __esModule: true, default: createPrismaMock() };
});
jest.mock('../../services/socketService');
jest.mock('../../services/auditService');
jest.mock('../../services/emailService');
jest.mock('../../services/notificationPreferenceService');
jest.mock('../../services/oauthService');

// Mock jwt secret (必须在 import 之前，使用字面值避免引用提升问题)
jest.mock('../../config/env', () => ({
  env: {
    jwtSecret: 'test-secret-key-for-jest',
    jwtExpiresIn: '7d',
    clientUrl: 'http://localhost:3000',
  },
}));

import supertest from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import express from 'express';
import authRoutes from '../../routes/auth';
import { createTestApp } from '../../test/setup';

const TEST_JWT_SECRET = 'test-secret-key-for-jest';

// 获取 mocked prisma
// eslint-disable-next-line @typescript-eslint/no-require-imports
const prisma = require('../../config/database').default;

function buildApp() {
  const app = createTestApp();
  app.use('/api/auth', authRoutes);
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

describe('Auth API - /api/auth', () => {
  let request: supertest.Agent;

  const mockUser = {
    id: 'user-001',
    email: 'test@example.com',
    username: 'testuser',
    password: 'hashed-password-placeholder',
    role: 'developer',
    avatar: null,
    createdAt: new Date(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const app = buildApp();
    request = supertest(app) as unknown as supertest.Agent;
  });

  // ============================================================
  // POST /api/auth/register
  // ============================================================
  describe('POST /api/auth/register', () => {
    it('应该成功注册新用户并返回 token', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({
        id: 'user-new',
        email: 'new@example.com',
        username: 'newuser',
        role: 'developer',
        avatar: null,
      });

      const res = await request.post('/api/auth/register').send({
        email: 'new@example.com',
        username: 'newuser',
        password: 'password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user.email).toBe('new@example.com');
      expect(res.body.data.user.username).toBe('newuser');
      expect(res.body.data.user.password).toBeUndefined();
    });

    it('缺少必填字段时应返回 400', async () => {
      const res = await request.post('/api/auth/register').send({
        email: 'incomplete@example.com',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('必填');
    });

    it('邮箱或用户名已存在时应返回 409', async () => {
      prisma.user.findFirst.mockResolvedValue(mockUser);

      const res = await request.post('/api/auth/register').send({
        email: 'test@example.com',
        username: 'testuser',
        password: 'password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toContain('已被注册');
    });
  });

  // ============================================================
  // POST /api/auth/login
  // ============================================================
  describe('POST /api/auth/login', () => {
    it('应该成功登录并返回 token', async () => {
      const hashedPw = await bcrypt.hash('correct-password', 10);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        password: hashedPw,
      });

      const res = await request.post('/api/auth/login').send({
        email: 'test@example.com',
        password: 'correct-password',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.user.id).toBe('user-001');
    });

    it('错误密码时应返回 401', async () => {
      const hashedPw = await bcrypt.hash('correct-password', 10);
      prisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        password: hashedPw,
      });

      const res = await request.post('/api/auth/login').send({
        email: 'test@example.com',
        password: 'wrong-password',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('用户不存在时应返回 401', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request.post('/api/auth/login').send({
        email: 'nonexistent@example.com',
        password: 'some-password',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  // ============================================================
  // GET /api/auth/me
  // ============================================================
  describe('GET /api/auth/me', () => {
    it('无 token 时应返回 401', async () => {
      const res = await request.get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('有效 token 时应返回用户信息', async () => {
      const token = jwt.sign({ userId: 'user-001' }, TEST_JWT_SECRET);

      prisma.user.findUnique.mockResolvedValue({
        id: 'user-001',
        email: 'test@example.com',
        username: 'testuser',
        role: 'developer',
        avatar: null,
        createdAt: new Date(),
      });

      const res = await request
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.id).toBe('user-001');
      expect(res.body.data.email).toBe('test@example.com');
    });
  });
});