/**
 * API 冒烟测试 - 配置模块
 *
 * 支持通过环境变量覆盖默认配置，适应不同环境（开发/测试/生产）。
 * 所有配置项均为可选，拥有合理的默认值。
 */

// ============================================================
// 类型定义
// ============================================================

export interface SmokeTestConfig {
  /** 基础 URL，默认为 http://localhost:3001/api */
  baseUrl: string;
  /** 请求超时时间（毫秒） */
  timeout: number;
  /** 认证信息：用于需要认证的接口 */
  auth: {
    /** 测试账号邮箱 */
    email: string;
    /** 测试账号密码 */
    password: string;
    /** 测试账号工号（可选，用于工号登录） */
    employeeId?: string;
  };
  /** 报告输出选项 */
  report: {
    /** 是否生成 JSON 报告 */
    json: boolean;
    /** 是否生成控制台摘要 */
    console: boolean;
    /** 报告输出目录 */
    outputDir: string;
  };
  /** 是否跳过需要删除操作的测试（避免污染数据） */
  skipDestructive: boolean;
  /** 是否跳过需要权限的测试 */
  skipAuthorized: boolean;
  /** 并发数（同时发送的请求数，0 表示不限制） */
  concurrency: number;
  /** 性能阈值：响应时间超过此值（ms）视为警告 */
  performanceWarningThreshold: number;
  /** 性能阈值：响应时间超过此值（ms）视为失败 */
  performanceErrorThreshold: number;
}

// ============================================================
// 环境变量解析
// ============================================================

function envStr(key: string, fallback: string): string {
  return process.env[key] || fallback;
}

function envInt(key: string, fallback: number): number {
  const val = process.env[key];
  if (val === undefined) return fallback;
  const num = parseInt(val, 10);
  return isNaN(num) ? fallback : num;
}

function envBool(key: string, fallback: boolean): boolean {
  const val = process.env[key];
  if (val === undefined) return fallback;
  return val === '1' || val.toLowerCase() === 'true';
}

// ============================================================
// 默认配置
// ============================================================

const defaultConfig: SmokeTestConfig = {
  baseUrl: envStr('API_SMOKE_BASE_URL', 'http://localhost:3001/api'),
  timeout: envInt('API_SMOKE_TIMEOUT', 15000),
  auth: {
    email: envStr('API_SMOKE_TEST_EMAIL', 'admin@pm.com'),
    password: envStr('API_SMOKE_TEST_PASSWORD', 'admin123'),
    employeeId: envStr('API_SMOKE_TEST_EMPLOYEE_ID', undefined as unknown as string) || undefined,
  },
  report: {
    json: envBool('API_SMOKE_REPORT_JSON', true),
    console: envBool('API_SMOKE_REPORT_CONSOLE', true),
    outputDir: envStr('API_SMOKE_REPORT_DIR', './test-reports'),
  },
  skipDestructive: envBool('API_SMOKE_SKIP_DESTRUCTIVE', false),
  skipAuthorized: envBool('API_SMOKE_SKIP_AUTHORIZED', false),
  concurrency: envInt('API_SMOKE_CONCURRENCY', 5),
  performanceWarningThreshold: envInt('API_SMOKE_PERF_WARN_MS', 1000),
  performanceErrorThreshold: envInt('API_SMOKE_PERF_ERROR_MS', 5000),
};

/**
 * 获取当前测试配置
 * 可通过环境变量 API_SMOKE_* 覆盖默认值
 */
export function getConfig(): SmokeTestConfig {
  return { ...defaultConfig };
}

/**
 * 常见环境预设
 */
export const envPresets = {
  /** 本地开发环境 */
  dev: (): Partial<SmokeTestConfig> => ({
    baseUrl: 'http://localhost:3001/api',
    timeout: 15000,
  }),
  /** 测试环境 */
  test: (): Partial<SmokeTestConfig> => ({
    baseUrl: 'http://test-server:3001/api',
    timeout: 20000,
  }),
  /** 生产环境（只读模式，跳过破坏性操作） */
  production: (): Partial<SmokeTestConfig> => ({
    baseUrl: 'https://api.example.com',
    timeout: 30000,
    skipDestructive: true,
    skipAuthorized: false,
  }),
} as const;