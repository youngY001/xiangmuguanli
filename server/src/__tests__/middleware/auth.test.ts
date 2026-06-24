/**
 * 认证中间件单元测试
 *
 * 测试 JWT 认证和 API Key 认证两种模式
 */

jest.mock('../../config/database', () => {
  const { createPrismaMock } = require('../../test/mocks');
  return { __esModule: true, default: createPrismaMock() };
});

jest.mock('../../config/env', () => ({
  env: {
    jwtSecret: 'test-secret-key-for-jest',
    jwtExpiresIn: '7d',
    apiKeySecret: 'test-api-key-secret',
  },
}));

import jwt from 'jsonwebtoken';
import { authenticate } from '../../middleware/auth';

const TEST_JWT_SECRET = 'test-secret-key-for-jest';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prisma = require('../../config/database').default;

function createMockReqRes(headers: Record<string, string> = {}) {
  const req = {
    headers,
    user: undefined,
  } as any;
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  } as any;
  const next = jest.fn();
  return { req, res, next };
}

describe('authenticate 中间件', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('JWT 认证', () => {
    it('有效 Bearer token 应调用 next() 并设置 req.user', async () => {
      const token = jwt.sign(
        { userId: 'user-001', role: 'admin', username: 'admin' },
        TEST_JWT_SECRET,
      );
      const { req, res, next } = createMockReqRes({
        authorization: `Bearer ${token}`,
      });

      await authenticate(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.id).toBe('user-001');
      expect(req.user.role).toBe('admin');
      expect(res.status).not.toHaveBeenCalled();
    });

    it('无效 JWT token 应返回 401', async () => {
      const { req, res, next } = createMockReqRes({
        authorization: 'Bearer invalid-token',
      });

      prisma.apiKey.findFirst.mockResolvedValue(null);

      await authenticate(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('缺少 Authorization header 应返回 401', async () => {
      prisma.apiKey.findFirst.mockResolvedValue(null);

      const { req, res, next } = createMockReqRes();

      await authenticate(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('空 Bearer token 应返回 401', async () => {
      prisma.apiKey.findFirst.mockResolvedValue(null);

      const { req, res, next } = createMockReqRes({
        authorization: 'Bearer ',
      });

      await authenticate(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('过期的 JWT token 应返回 401', async () => {
      const token = jwt.sign(
        { userId: 'user-001', role: 'admin', username: 'admin' },
        TEST_JWT_SECRET,
        { expiresIn: '-1s' },
      );

      prisma.apiKey.findFirst.mockResolvedValue(null);

      const { req, res, next } = createMockReqRes({
        authorization: `Bearer ${token}`,
      });

      await authenticate(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  describe('API Key 认证', () => {
    it('有效 API Key 应调用 next() 并设置 req.user', async () => {
      const mockUser = {
        id: 'user-002',
        role: 'developer',
        username: 'apiuser',
        email: 'api@test.com',
      };
      prisma.apiKey.findFirst.mockResolvedValue({
        id: 'key-001',
        user: mockUser,
      });

      const { req, res, next } = createMockReqRes({
        'x-api-key': 'pm-test-api-key-12345',
      });

      await authenticate(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.id).toBe('user-002');
    });

    it('无效 API Key 应返回 401', async () => {
      prisma.apiKey.findFirst.mockResolvedValue(null);

      const { req, res, next } = createMockReqRes({
        'x-api-key': 'invalid-key',
      });

      await authenticate(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });
});
