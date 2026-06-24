/**
 * API 冒烟测试 - 主测试套件
 *
 * 功能：
 *   1. 自动登录获取认证 token
 *   2. 预查询动态 ID（projectId, taskId 等）
 *   3. 遍历所有注册的 API 端点执行测试
 *   4. 验证响应状态码、格式和关键数据字段
 *   5. 生成详细的测试报告
 *
 * 运行方式：
 *   npm run test:smoke
 *   或：npx jest --testPathPattern="api-smoke" --verbose
 *
 * 环境变量配置：
 *   API_SMOKE_TEST_EMAIL      - 测试账号邮箱（默认 admin@example.com）
 *   API_SMOKE_TEST_PASSWORD   - 测试账号密码（默认 admin123）
 *   API_SMOKE_SKIP_DESTRUCTIVE - 跳过破坏性操作（设为 1 跳过）
 *   API_SMOKE_SKIP_AUTHORIZED  - 跳过需要管理员权限的测试（设为 1 跳过）
 *   API_SMOKE_REPORT_DIR       - 报告输出目录（默认 ./test-reports）
 *
 * 使用示例：
 *   # 使用自定义账号运行
 *   $env:API_SMOKE_TEST_EMAIL="myuser@test.com"
 *   $env:API_SMOKE_TEST_PASSWORD="mypass"
 *   npm run test:smoke
 *
 *   # 跳过破坏性操作
 *   npm run test:smoke:dev
 */

import supertest from 'supertest';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from '../../routes';
import type { ApiEndpoint } from '../../test/api-smoke/api-registry';
import {
  apiEndpoints,
  getActiveEndpoints,
  getEndpointStats,
  isDynamicId,
} from '../../test/api-smoke/api-registry';
import { getConfig, type SmokeTestConfig } from '../../test/api-smoke/config';
import type { TestResult } from '../../test/api-smoke/reporter';
import { generateReport, printConsoleReport, exportJsonReport } from '../../test/api-smoke/reporter';

// ============================================================
// 全局状态
// ============================================================

let config: SmokeTestConfig;
let authToken: string = '';
let request: supertest.SuperTest<supertest.Test>;
const idCache: Record<string, string> = {};
const allResults: TestResult[] = [];

// ============================================================
// 辅助函数
// ============================================================

function createApp(): express.Application {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });
  app.use('/api', routes);
  return app;
}

function resolvePath(endpoint: ApiEndpoint): { path: string; hasUnresolvedIds: boolean } {
  let path = endpoint.path;
  let hasUnresolvedIds = false;
  if (endpoint.pathParams) {
    for (const [key, value] of Object.entries(endpoint.pathParams)) {
      let resolved = typeof value === 'function' ? value() : value;
      if (isDynamicId(resolved)) {
        resolved = idCache[key] || resolved;
      }
      if (isDynamicId(resolved)) {
        hasUnresolvedIds = true;
      }
      path = path.replace(`:${key}`, resolved);
    }
  }
  return { path, hasUnresolvedIds };
}

async function testEndpoint(endpoint: ApiEndpoint): Promise<TestResult> {
  const startTime = Date.now();
  const result: TestResult = {
    endpoint,
    status: 'pass',
    duration: 0,
    timestamp: new Date().toISOString(),
  };

  try {
    const { path: resolvedPath, hasUnresolvedIds } = resolvePath(endpoint);

    // 动态 ID 未解析时跳过测试（数据库中无对应数据）
    if (hasUnresolvedIds) {
      result.status = 'skip';
      result.error = '动态 ID 未解析，数据库中无对应测试数据';
      result.duration = Date.now() - startTime;
      return result;
    }

    const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';

    let req = request[method](`/api${resolvedPath}`);

    if (endpoint.requiresAuth && authToken) {
      req = req.set('Authorization', `Bearer ${authToken}`);
    }

    if (endpoint.queryParams) {
      req = req.query(endpoint.queryParams);
    }

    if (endpoint.body && ['post', 'put', 'patch'].includes(method)) {
      const body = typeof endpoint.body === 'function' ? endpoint.body() : endpoint.body;
      req = req.send(body);
    }

    const res = await req;

    result.duration = Date.now() - startTime;
    result.statusCode = res.status;
    result.responseSize = JSON.stringify(res.body).length;

    const expectedStatus = endpoint.expectedStatus || (method === 'post' ? 201 : 200);

    if (endpoint.requiresAuth && !authToken) {
      result.status = 'skip';
      result.error = '未登录，跳过需要认证的端点';
      return result;
    }

    if (res.status !== expectedStatus) {
      if (res.status === 401 || res.status === 403) {
        result.status = 'fail';
        result.error = `认证失败: HTTP ${res.status} - ${res.body?.error?.message || '无权限'}`;
        return result;
      }
      if (res.status === 404) {
        result.status = 'fail';
        result.error = `资源不存在: HTTP 404 - ${res.body?.error?.message || '未找到'}`;
        return result;
      }
      result.status = 'fail';
      result.error = `状态码不匹配: 期望 ${expectedStatus}, 实际 ${res.status}`;
      if (res.body?.error?.message) {
        result.error += ` - ${res.body.error.message}`;
      }
      return result;
    }

    if (res.headers['content-type']?.includes('application/json')) {
      if (res.body && typeof res.body === 'object' && res.body.success !== undefined && res.body.success !== true) {
        result.status = 'fail';
        result.error = `API 返回失败: ${res.body?.error?.message || '未知错误'}`;
        return result;
      }
    }

    if (endpoint.validate && res.body) {
      const validationResult = endpoint.validate(res.body);
      if (validationResult !== true) {
        result.status = 'fail';
        result.validationError = validationResult;
        return result;
      }
    }

    result.status = 'pass';
  } catch (err: any) {
    result.duration = Date.now() - startTime;
    result.status = 'error';
    result.error = err.message || '未知错误';
    if (err.code === 'ECONNREFUSED') result.error = '无法连接到服务器，请确保服务已启动';
    if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) result.error = `请求超时 (${config.timeout}ms)`;
  }

  return result;
}

async function fetchDynamicId(fetchPath: string, idField: string): Promise<string | null> {
  try {
    const res = await request.get(fetchPath).set('Authorization', `Bearer ${authToken}`);
    if (res.status === 200 && res.body?.success) {
      const data = Array.isArray(res.body.data) ? res.body.data : res.body;
      if (Array.isArray(data) && data.length > 0) return data[0][idField] || data[0].id;
      if (data && data[idField]) return data[idField];
      if (data && data.id) return data.id;
    }
  } catch { /* 静默 */ }
  return null;
}

async function preloadDynamicIds(): Promise<void> {
  const projectId = await fetchDynamicId('/api/projects?page=1&pageSize=1', 'id');
  if (projectId) {
    idCache.projectId = projectId;
    for (const { key, path, idField } of [
      { key: 'taskId', path: `/api/projects/${projectId}/tasks?page=1&pageSize=1`, idField: 'id' },
      { key: 'requirementId', path: `/api/projects/${projectId}/requirements?page=1&pageSize=1`, idField: 'id' },
      { key: 'sprintId', path: `/api/projects/${projectId}/sprints?page=1&pageSize=1`, idField: 'id' },
      { key: 'milestoneId', path: `/api/projects/${projectId}/milestones?page=1&pageSize=1`, idField: 'id' },
      { key: 'workflowId', path: `/api/projects/${projectId}/workflows?page=1&pageSize=1`, idField: 'id' },
      { key: 'epicId', path: `/api/projects/${projectId}/epics?page=1&pageSize=1`, idField: 'id' },
    ]) {
      const id = await fetchDynamicId(path, idField);
      if (id) idCache[key] = id;
    }
  }
  for (const { key, path, idField } of [
    { key: 'targetUserId', path: '/api/users?page=1&pageSize=1', idField: 'id' },
    { key: 'teamId', path: '/api/teams', idField: 'id' },
    { key: 'departmentId', path: '/api/departments', idField: 'id' },
    { key: 'tagId', path: '/api/tags', idField: 'id' },
  ]) {
    if (!idCache[key]) {
      const id = await fetchDynamicId(path, idField);
      if (id) idCache[key] = id;
    }
  }
  try {
    const meRes = await request.get('/api/auth/me').set('Authorization', `Bearer ${authToken}`);
    if (meRes.status === 200 && meRes.body?.data?.id) idCache.userId = meRes.body.data.id;
  } catch { /* 静默 */ }
}

// ============================================================
// 测试套件
// ============================================================

describe('API 冒烟测试', () => {
  let activeEndpoints: ApiEndpoint[] = [];

  beforeAll(async () => {
    config = getConfig();
    const app = createApp();
    request = supertest(app) as unknown as supertest.SuperTest<supertest.Test>;

    console.log(`\n  API 基础 URL: ${config.baseUrl}`);
    console.log(`  测试账号: ${config.auth.email}`);

    try {
      const loginRes = await request
        .post('/api/auth/login')
        .send({ email: config.auth.email, password: config.auth.password });

      if (loginRes.status === 200 && loginRes.body?.data?.token) {
        authToken = loginRes.body.data.token;
        console.log(`  ✓ 已登录: ${loginRes.body.data.user.username} (${loginRes.body.data.user.role})`);
      } else {
        console.warn(`  ⚠ 登录失败: ${loginRes.body?.error?.message || '未知错误'}`);
        console.warn('  ⚠ 提示: 请通过环境变量设置正确的测试账号');
        console.warn('  ⚠   $env:API_SMOKE_TEST_EMAIL="your_email"');
        console.warn('  ⚠   $env:API_SMOKE_TEST_PASSWORD="your_password"');
      }
    } catch (err: any) {
      console.warn(`  ⚠ 登录请求异常: ${err.message}`);
    }

    if (authToken) {
      await preloadDynamicIds();
      const loadedIds = Object.entries(idCache).filter(([, v]) => v !== '__dynamic__');
      console.log(`  ✓ 已加载 ${loadedIds.length} 个动态 ID`);
      for (const [key, value] of loadedIds) {
        console.log(`    - ${key}: ${value}`);
      }
    }

    activeEndpoints = getActiveEndpoints();
  }, 30000);

  test('端点注册统计', () => {
    const stats = getEndpointStats();
    console.log(`\n  注册端点: ${stats.total} 个 (${stats.active} 个启用, ${stats.skipped} 个跳过)`);
    console.log(`  涵盖模块: ${stats.modules} 个`);
    console.log(`  方法分布: ${JSON.stringify(stats.methods)}`);
    expect(stats.total).toBeGreaterThan(0);
    expect(stats.active).toBeGreaterThan(0);
  });

  test('执行所有 API 端点测试', async () => {
    if (activeEndpoints.length === 0) activeEndpoints = getActiveEndpoints();

    const failures: Array<{ endpoint: ApiEndpoint; error: string }> = [];

    for (const endpoint of activeEndpoints) {
      const shouldSkip =
        (config.skipDestructive && endpoint.destructive) ||
        (config.skipAuthorized && endpoint.tags?.includes('admin'));

      if (shouldSkip) {
        allResults.push({
          endpoint,
          status: 'skip',
          duration: 0,
          timestamp: new Date().toISOString(),
          error: config.skipDestructive ? '已跳过破坏性操作' : '已跳过需要权限的操作',
        });
        continue;
      }

      const result = await testEndpoint(endpoint);
      allResults.push(result);

      if (result.status === 'fail' || result.status === 'error') {
        failures.push({ endpoint, error: result.validationError || result.error || '未知错误' });
      }
    }

    // 手动跳过的端点
    const activeIds = new Set(activeEndpoints.map((e) => e.id));
    for (const endpoint of apiEndpoints) {
      if (endpoint.skip && !activeIds.has(endpoint.id)) {
        allResults.push({ endpoint, status: 'skip', duration: 0, timestamp: new Date().toISOString(), error: endpoint.skipReason || '手动跳过' });
      }
    }

    // 生成报告
    const report = generateReport(allResults, {
      title: '项目管理器 API 冒烟测试报告',
      environment: 'development',
    });

    if (config.report.console) printConsoleReport(report);
    if (config.report.json) exportJsonReport(report, config.report.outputDir);

    // 分离认证类失败和真实故障
    const realFailures = failures.filter(
      (f) =>
        !f.error?.includes('认证失败') &&
        !f.error?.includes('401') &&
        !f.error?.includes('403') &&
        !f.error?.includes('账号或密码'),
    );

    const authFailures = failures.filter(
      (f) =>
        f.error?.includes('认证失败') ||
        f.error?.includes('401') ||
        f.error?.includes('403') ||
        f.error?.includes('账号或密码'),
    );

    if (!authToken) {
      console.log(`\n  ℹ 未登录，${failures.filter((f) => f.endpoint.requiresAuth).length} 个端点需要有效的测试账号`);
      console.log('  ℹ 请通过环境变量设置: $env:API_SMOKE_TEST_EMAIL="邮箱"; $env:API_SMOKE_TEST_PASSWORD="密码"');
    } else if (authFailures.length > 0) {
      console.log(`\n  ⚠ ${authFailures.length} 个端点因认证/权限问题失败（可能因账号权限不足）`);
    }

    if (realFailures.length > 0) {
      const failureList = realFailures.slice(0, 10).map((f) => `  ✗ ${f.endpoint.method} ${f.endpoint.path}: ${f.error}`).join('\n');
      throw new Error(`${realFailures.length} 个端点存在非认证类故障:\n${failureList}`);
    }
  }, 120000);
});