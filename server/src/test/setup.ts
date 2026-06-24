import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

/**
 * 创建用于测试的 Express 应用实例（不启动监听）
 * 各测试文件自行挂载需要测试的路由
 */
export function createTestApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  return app;
}

/**
 * 模拟 JWT secret，与 .env.test 中的值保持一致
 */
export const TEST_JWT_SECRET = 'test-secret-key-for-jest';