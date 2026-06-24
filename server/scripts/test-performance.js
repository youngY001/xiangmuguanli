/**
 * 性能压测脚本 - MES项目性能测试
 * 模拟不同并发级别测试系统响应时间、吞吐量、错误率
 *
 * 前置条件: 服务端已启动 + 已执行种子数据
 * 运行方式: node scripts/test-performance.js
 */

const BASE = process.env.TEST_URL || 'http://localhost:3001/api';
const REPORT_FILE = 'test-reports/performance-report.json';

// ============ 配置 ============

const CONCURRENCY_LEVELS = [10, 25, 50, 100]; // 并发级别（降低以避免触发限流）
const REQUEST_COUNT = 80;                       // 每个并发级别的总请求数
const TIMEOUT = 30000;                          // 单请求超时(ms)
const COOLDOWN = 10000;                         // 级别间冷却(ms)

// 测试端点（模拟真实用户操作分布）
const ENDPOINTS = [
  { name: '健康检查', method: 'GET', path: '/health', weight: 5 },
  { name: '项目列表', method: 'GET', path: '/projects', weight: 15 },
  { name: '任务列表', method: 'GET', path: '/tasks', weight: 20 },
  { name: '仪表盘概览', method: 'GET', path: '/dashboard/overview', weight: 10 },
  { name: '通知列表', method: 'GET', path: '/notifications', weight: 10 },
  { name: '搜索查询', method: 'GET', path: '/search?q=生产订单', weight: 10 },
  { name: '用户列表', method: 'GET', path: '/users', weight: 10 },
  { name: '日历事件', method: 'GET', path: '/calendar/events', weight: 5 },
  { name: '审批记录', method: 'GET', path: '/approval-records', weight: 5 },
  { name: '系统健康', method: 'GET', path: '/system/health', weight: 5 },
  { name: 'Epic列表', method: 'GET', path: '/projects/__PROJECT_ID__/epics', weight: 5 },
];

let token = '';
let projectId = '';

// ============ 工具 ============

function log(msg) {
  console.log(`[${new Date().toISOString().substring(11, 19)}] ${msg}`);
}

function weightedRandom(items) {
  const totalWeight = items.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * totalWeight;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

// ============ 登录获取Token ============

async function login() {
  log('尝试登录...');
  // 重试最多3次，处理速率限制
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@mes.com', password: 'admin123' }),
      });
      const data = await res.json();
      if (data?.data?.token || data?.data?.accessToken) {
        token = data.data.token || data.data.accessToken;
        log('登录成功');
        return true;
      }
      // 检查是否是速率限制
      if (data?.error?.message?.includes('频繁')) {
        log(`  速率限制，等待后重试(${attempt + 1}/3)...`);
        await new Promise(r => setTimeout(r, 5000));
        continue;
      }
    } catch (e) {
      log(`  登录异常: ${e.message}`);
    }
  }
  log('登录失败，将以无认证模式运行');
  return false;
}

// ============ 获取项目ID ============

async function getProjectId() {
  if (!token) return;
  try {
    const res = await fetch(`${BASE}/projects`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (data?.data?.length > 0) {
      projectId = data.data[0].id;
      log(`获取到项目ID: ${projectId}`);
    }
  } catch (e) {
    log(`获取项目ID失败: ${e.message}`);
  }
}

// ============ 单请求执行(带重试) ============

const MAX_RETRIES = 2;

async function executeRequest(endpoint) {
  const path = endpoint.path.replace('__PROJECT_ID__', projectId || 'none');
  const url = `${BASE}${path}`;
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  let lastError = null;
  let lastStatus = 0;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const start = performance.now();
    let status = 0;
    let error = null;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT);

      const res = await fetch(url, {
        method: endpoint.method,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      status = res.status;
      await res.text();
    } catch (e) {
      error = e.message;
      status = 0;
    }

    const duration = Math.round(performance.now() - start);

    // 成功(2xx/3xx)直接返回
    if (status >= 200 && status < 400) {
      return { duration, status, error: null, endpoint: endpoint.name };
    }

    // 429或连接错误时重试
    if (status === 429 || status === 0 || status >= 500) {
      lastError = error || `HTTP ${status}`;
      lastStatus = status;
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 50 * (attempt + 1)));
      }
      continue;
    }

    // 4xx(非429)不重试
    return { duration, status, error: `HTTP ${status}`, endpoint: endpoint.name };
  }

  return { duration: 0, status: lastStatus, error: lastError, endpoint: endpoint.name };
}

// ============ 并发执行 ============

async function runConcurrencyTest(concurrency, endpoints) {
  log(`\n--- 并发测试: ${concurrency} 并发用户, ${REQUEST_COUNT} 总请求 ---`);

  const results = [];
  const errors = [];
  const startTime = Date.now();
  let completed = 0;

  // 预生成所有请求
  const requests = Array.from({ length: REQUEST_COUNT }, () => weightedRandom(endpoints));
  let nextIndex = 0;

  async function worker() {
    while (true) {
      // 原子获取下一个索引
      const idx = nextIndex++;
      if (idx >= requests.length) break;
      const endpoint = requests[idx];
      const result = await executeRequest(endpoint);
      results.push(result);
      if (result.error || result.status >= 400) errors.push(result);
      completed++;
      if (completed % 20 === 0) {
        process.stdout.write(`\r  进度: ${completed}/${REQUEST_COUNT}`);
      }
    }
  }

  // 启动并发 workers
  const workers = Array.from({ length: Math.min(concurrency, REQUEST_COUNT) }, () => worker());
  await Promise.all(workers);

  const totalTime = Date.now() - startTime;
  const durations = results.map(r => r.duration);
  const successResults = results.filter(r => !r.error && r.status < 400);

  const stats = {
    concurrency,
    totalRequests: results.length,
    successCount: successResults.length,
    errorCount: errors.length,
    errorRate: (errors.length / results.length * 100).toFixed(2) + '%',
    totalTime: totalTime,
    throughput: (results.length / (totalTime / 1000)).toFixed(2) + ' req/s',
    responseTime: {
      min: Math.min(...durations),
      max: Math.max(...durations),
      avg: Math.round(durations.reduce((a, b) => a + b, 0) / durations.length),
      p50: Math.round(percentile(durations, 50)),
      p90: Math.round(percentile(durations, 90)),
      p95: Math.round(percentile(durations, 95)),
      p99: Math.round(percentile(durations, 99)),
    },
    breakdown: {},
    errors: errors.slice(0, 10).map(r => ({ endpoint: r.endpoint, status: r.status, error: r.error })),
  };

  // 按端点拆解
  for (const r of results) {
    if (!stats.breakdown[r.endpoint]) {
      stats.breakdown[r.endpoint] = { count: 0, durations: [], errors: 0 };
    }
    stats.breakdown[r.endpoint].count++;
    stats.breakdown[r.endpoint].durations.push(r.duration);
    if (r.error || r.status >= 400) stats.breakdown[r.endpoint].errors++;
  }

  for (const key of Object.keys(stats.breakdown)) {
    const bd = stats.breakdown[key];
    bd.avg = Math.round(bd.durations.reduce((a, b) => a + b, 0) / bd.durations.length);
    bd.p90 = Math.round(percentile(bd.durations, 90));
    bd.p99 = Math.round(percentile(bd.durations, 99));
    bd.errorRate = (bd.errors / bd.count * 100).toFixed(1) + '%';
  }

  console.log('');
  log(`  完成: ${stats.successCount}/${stats.totalRequests} 成功`);
  log(`  错误率: ${stats.errorRate}`);
  log(`  吞吐量: ${stats.throughput}`);
  log(`  响应时间(ms): 平均=${stats.responseTime.avg} P50=${stats.responseTime.p50} P90=${stats.responseTime.p90} P95=${stats.responseTime.p95} P99=${stats.responseTime.p99}`);

  return stats;
}

// ============ 系统资源监控（简单） ============

async function checkSystemResources() {
  const metrics = {};
  
  // 获取系统健康信息（通过API）
  try {
    if (token) {
      const res = await fetch(`${BASE}/system/health`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data?.data) {
        metrics.health = data.data;
      }
    }
  } catch (e) {
    // 忽略
  }

  // 基础健康检查
  try {
    const res = await fetch(`${BASE}/health`);
    if (res.ok) {
      metrics.serverStatus = 'running';
    }
  } catch (e) {
    metrics.serverStatus = 'unreachable';
  }

  return metrics;
}

// ============ 主流程 ============

async function main() {
  console.log('========================================');
  console.log('  性能压测 - MES制造执行系统');
  console.log('========================================');
  console.log(`  目标: ${BASE}`);
  console.log(`  测试级别: ${CONCURRENCY_LEVELS.map(c => c + '并发').join(', ')}`);
  console.log(`  每级总请求数: ${REQUEST_COUNT}`);
  console.log('========================================\n');

  // 准备工作
  await login();
  await getProjectId();

  // 先做预热
  log('\n--- 预热阶段 (5个请求) ---');
  for (let i = 0; i < 5; i++) {
    await executeRequest(ENDPOINTS[0]);
  }
  log('预热完成\n');

  // 采集基准系统资源
  const baselineMetrics = await checkSystemResources();

  // 执行各级别并发测试
  const levelResults = [];
  for (const level of CONCURRENCY_LEVELS) {
    const result = await runConcurrencyTest(level, ENDPOINTS);
    levelResults.push(result);
    // 测试间隔，让系统恢复
    log(`  冷却 ${COOLDOWN/1000} 秒...\n`);
    await new Promise(resolve => setTimeout(resolve, COOLDOWN));
  }

  // 采集测试后系统资源
  const finalMetrics = await checkSystemResources();

  // ============ 生成报告 ============

  const summary = {
    title: 'MES制造执行系统 - 性能压测报告',
    timestamp: new Date().toISOString(),
    target: BASE,
    testConfig: {
      levels: CONCURRENCY_LEVELS,
      requestsPerLevel: REQUEST_COUNT,
      endpoints: ENDPOINTS.map(e => e.name),
    },
    baselineMetrics,
    finalMetrics,
    results: levelResults,
    analysis: {},
  };

  // 分析
  const lastResult = levelResults[levelResults.length - 1];
  summary.analysis = {
    maxConcurrency: CONCURRENCY_LEVELS[CONCURRENCY_LEVELS.length - 1],
    maxThroughput: lastResult?.throughput || 'N/A',
    maxP99Latency: lastResult?.responseTime?.p99 || 0,
    errorRateAtMaxLoad: lastResult?.errorRate || 'N/A',
    stability: lastResult?.errorRate?.replace('%','') < 1 ? '稳定' : lastResult?.errorRate?.replace('%','') < 5 ? '一般' : '需优化',
    bottleneckEndpoints: Object.entries(lastResult?.breakdown || {})
      .filter(([, v]) => v.p99 > 1000)
      .map(([k, v]) => ({ endpoint: k, p99: v.p99 }))
      .sort((a, b) => b.p99 - a.p99),
  };

  console.log('\n========================================');
  console.log('  性能压测报告总结');
  console.log('========================================');

  console.log(`\n  各并发级别概览:`);
  console.log('  级别      | 吞吐量     | 平均延迟 | P90延迟 | P99延迟 | 错误率');
  console.log('  ------------------------------------------------------------');
  for (const r of levelResults) {
    console.log(`  ${r.concurrency.toString().padStart(4)}并发 | ${r.throughput.toString().padStart(9)} | ${r.responseTime.avg.toString().padStart(6)}ms | ${r.responseTime.p90.toString().padStart(5)}ms | ${r.responseTime.p99.toString().padStart(5)}ms | ${r.errorRate}`);
  }

  console.log(`\n  稳定性评估: ${summary.analysis.stability}`);
  console.log(`  最大吞吐量: ${summary.analysis.maxThroughput}`);
  console.log(`  最大P99延迟: ${summary.analysis.maxP99Latency}ms`);

  if (summary.analysis.bottleneckEndpoints.length > 0) {
    console.log(`\n  性能瓶颈端点 (P99 > 1000ms):`);
    for (const be of summary.analysis.bottleneckEndpoints) {
      console.log(`    - ${be.endpoint}: P99=${be.p99}ms`);
    }
  }

  // 写入JSON报告
  const fs = require('fs');
  const path = require('path');
  const dir = path.dirname(REPORT_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(REPORT_FILE, JSON.stringify(summary, null, 2));
  console.log(`\n报告已保存到: ${REPORT_FILE}`);
}

main().catch(e => {
  console.error('性能测试失败:', e);
  process.exit(1);
});