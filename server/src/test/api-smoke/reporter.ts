/**
 * API 冒烟测试 - 报告生成器
 *
 * 生成详细的测试报告，支持：
 *   - 控制台彩色输出
 *   - JSON 文件导出
 *   - 按模块/状态/标签汇总
 *   - 性能指标统计
 */

import * as fs from 'fs';
import * as path from 'path';
import type { ApiEndpoint } from './api-registry';

// ============================================================
// 类型定义
// ============================================================

export type TestStatus = 'pass' | 'fail' | 'skip' | 'error';

export interface TestResult {
  /** 端点定义 */
  endpoint: ApiEndpoint;
  /** 测试状态 */
  status: TestStatus;
  /** HTTP 状态码 */
  statusCode?: number;
  /** 响应时间（毫秒） */
  duration: number;
  /** 错误信息 */
  error?: string;
  /** 验证失败原因 */
  validationError?: string;
  /** 响应体大小（字节） */
  responseSize?: number;
  /** 执行时间戳 */
  timestamp: string;
}

export interface TestReport {
  /** 报告标题 */
  title: string;
  /** 生成时间 */
  generatedAt: string;
  /** 测试环境 */
  environment: string;
  /** 总耗时 */
  totalDuration: number;
  /** 汇总统计 */
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    errors: number;
    passRate: string;
  };
  /** 按模块汇总 */
  byModule: Record<string, {
    total: number;
    passed: number;
    failed: number;
    passRate: string;
  }>;
  /** 按 HTTP 方法汇总 */
  byMethod: Record<string, {
    total: number;
    passed: number;
    failed: number;
  }>;
  /** 性能指标 */
  performance: {
    avgDuration: number;
    minDuration: number;
    maxDuration: number;
    p50: number;
    p95: number;
    p99: number;
    slowestEndpoints: Array<{ id: string; path: string; duration: number }>;
  };
  /** 所有测试结果 */
  results: TestResult[];
  /** 失败的测试详情 */
  failures: TestResult[];
  /** 警告信息 */
  warnings: string[];
}

// ============================================================
// ANSI 颜色代码
// ============================================================

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
  magenta: '\x1b[35m',
  white: '\x1b[37m',
};

function colorize(text: string, color: keyof typeof colors): string {
  return `${colors[color]}${text}${colors.reset}`;
}

// ============================================================
// 报告生成
// ============================================================

/**
 * 从测试结果数组生成完整报告
 */
export function generateReport(
  results: TestResult[],
  config: { title?: string; environment?: string },
): TestReport {
  const passed = results.filter((r) => r.status === 'pass');
  const failed = results.filter((r) => r.status === 'fail');
  const skipped = results.filter((r) => r.status === 'skip');
  const errors = results.filter((r) => r.status === 'error');
  const executed = results.filter((r) => r.status !== 'skip');

  const durations = executed.map((r) => r.duration).sort((a, b) => a - b);

  // 按模块汇总
  const byModule: TestReport['byModule'] = {};
  for (const r of results) {
    const mod = r.endpoint.module;
    if (!byModule[mod]) {
      byModule[mod] = { total: 0, passed: 0, failed: 0, passRate: '0%' };
    }
    byModule[mod].total++;
    if (r.status === 'pass') byModule[mod].passed++;
    if (r.status === 'fail' || r.status === 'error') byModule[mod].failed++;
  }
  for (const mod of Object.keys(byModule)) {
    const m = byModule[mod];
    m.passRate = m.total > 0 ? `${Math.round((m.passed / m.total) * 100)}%` : 'N/A';
  }

  // 按方法汇总
  const byMethod: TestReport['byMethod'] = {};
  for (const r of results) {
    const method = r.endpoint.method;
    if (!byMethod[method]) {
      byMethod[method] = { total: 0, passed: 0, failed: 0 };
    }
    byMethod[method].total++;
    if (r.status === 'pass') byMethod[method].passed++;
    if (r.status === 'fail' || r.status === 'error') byMethod[method].failed++;
  }

  // 性能指标
  const p50 = durations.length > 0 ? durations[Math.floor(durations.length * 0.5)] : 0;
  const p95 = durations.length > 0 ? durations[Math.floor(durations.length * 0.95)] : 0;
  const p99 = durations.length > 0 ? durations[Math.floor(durations.length * 0.99)] : 0;

  const slowestEndpoints = executed
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 10)
    .map((r) => ({
      id: r.endpoint.id,
      path: `${r.endpoint.method} ${r.endpoint.path}`,
      duration: r.duration,
    }));

  // 警告
  const warnings: string[] = [];
  const hasSlowEndpoints = executed.some((r) => r.duration > 2000);
  if (hasSlowEndpoints) {
    warnings.push('存在响应时间超过 2s 的慢端点，请检查性能');
  }
  const hasFailures = failed.length > 0;
  if (hasFailures) {
    warnings.push(`有 ${failed.length} 个端点测试失败，需要修复`);
  }

  return {
    title: config.title || 'API 冒烟测试报告',
    generatedAt: new Date().toISOString(),
    environment: config.environment || 'development',
    totalDuration: results.reduce((sum, r) => sum + r.duration, 0),
    summary: {
      total: results.length,
      passed: passed.length,
      failed: failed.length,
      skipped: skipped.length,
      errors: errors.length,
      passRate: results.length > 0
        ? `${Math.round((passed.length / results.length) * 100)}%`
        : '0%',
    },
    byModule,
    byMethod,
    performance: {
      avgDuration: durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : 0,
      minDuration: durations.length > 0 ? durations[0] : 0,
      maxDuration: durations.length > 0 ? durations[durations.length - 1] : 0,
      p50,
      p95,
      p99,
      slowestEndpoints,
    },
    results,
    failures: [...failed, ...errors],
    warnings,
  };
}

// ============================================================
// 控制台输出
// ============================================================

/**
 * 在控制台输出格式化的测试报告
 */
export function printConsoleReport(report: TestReport): void {
  const { summary, byModule, performance, failures, warnings } = report;

  console.log('\n' + '='.repeat(80));
  console.log(colorize(`  ${report.title}`, 'bold'));
  console.log('='.repeat(80));
  console.log(`  环境: ${colorize(report.environment, 'cyan')}`);
  console.log(`  时间: ${report.generatedAt}`);
  console.log(`  总耗时: ${(report.totalDuration / 1000).toFixed(2)}s`);
  console.log('');

  // 汇总表格
  console.log(colorize('  ── 测试汇总 ──', 'bold'));
  const total = summary.total;
  const passBar = '█'.repeat(Math.round((summary.passed / total) * 40));
  const failBar = '░'.repeat(Math.round((summary.failed / total) * 40));
  console.log(`  ${colorize('通过', 'green')}: ${summary.passed}  ${colorize('失败', 'red')}: ${summary.failed}  ${colorize('跳过', 'yellow')}: ${summary.skipped}`);
  console.log(`  通过率: ${colorize(summary.passRate, summary.passed === total ? 'green' : 'yellow')}`);
  console.log(`  [${colorize(passBar, 'green')}${colorize(failBar, 'red')}] ${summary.passRate}`);
  console.log('');

  // 按模块汇总
  console.log(colorize('  ── 按模块汇总 ──', 'bold'));
  const sortedModules = Object.entries(byModule).sort((a, b) => {
    // 有失败的放在前面
    if (a[1].failed > 0 && b[1].failed === 0) return -1;
    if (a[1].failed === 0 && b[1].failed > 0) return 1;
    return a[0].localeCompare(b[0]);
  });
  for (const [mod, stats] of sortedModules) {
    const status = stats.failed > 0
      ? colorize(`✗ ${stats.failed} 失败`, 'red')
      : colorize('✓ 全部通过', 'green');
    console.log(`  ${mod.padEnd(12)} ${stats.passRate.padStart(5)}  ${status}`);
  }
  console.log('');

  // 性能指标
  console.log(colorize('  ── 性能指标 ──', 'bold'));
  console.log(`  平均响应: ${performance.avgDuration}ms  |  最小: ${performance.minDuration}ms  |  最大: ${performance.maxDuration}ms`);
  console.log(`  P50: ${performance.p50}ms  |  P95: ${performance.p95}ms  |  P99: ${performance.p99}ms`);
  console.log('');

  if (performance.slowestEndpoints.length > 0) {
    console.log(colorize('  ── 最慢端点 (Top 5) ──', 'yellow'));
    for (const ep of performance.slowestEndpoints.slice(0, 5)) {
      const dur = ep.duration > 2000
        ? colorize(`${ep.duration}ms`, 'red')
        : ep.duration > 1000
          ? colorize(`${ep.duration}ms`, 'yellow')
          : `${ep.duration}ms`;
      console.log(`  ${ep.path.padEnd(50)} ${dur}`);
    }
    console.log('');
  }

  // 警告
  if (warnings.length > 0) {
    console.log(colorize('  ── 警告 ──', 'yellow'));
    for (const w of warnings) {
      console.log(`  ⚠  ${w}`);
    }
    console.log('');
  }

  // 失败详情
  if (failures.length > 0) {
    console.log(colorize('  ── 失败详情 ──', 'red'));
    for (const f of failures) {
      console.log(colorize(`\n  ✗ [${f.endpoint.module}] ${f.endpoint.description}`, 'red'));
      console.log(`    ${f.endpoint.method} ${f.endpoint.path}`);
      if (f.statusCode) {
        console.log(`    状态码: ${f.statusCode}`);
      }
      if (f.error) {
        console.log(`    错误: ${colorize(f.error, 'red')}`);
      }
      if (f.validationError) {
        console.log(`    验证失败: ${colorize(f.validationError, 'yellow')}`);
      }
      console.log(`    耗时: ${f.duration}ms`);
    }
    console.log('');
  }

  console.log('='.repeat(80));
  console.log(colorize(`  测试完成: ${summary.passed} 通过, ${summary.failed} 失败, ${summary.skipped} 跳过`, summary.failed === 0 ? 'green' : 'red'));
  console.log('='.repeat(80) + '\n');
}

// ============================================================
// JSON 报告导出
// ============================================================

/**
 * 将报告导出为 JSON 文件
 */
export function exportJsonReport(report: TestReport, outputDir: string): string {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `api-smoke-report-${timestamp}.json`;
  const filepath = path.join(outputDir, filename);

  fs.writeFileSync(filepath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`  报告已导出: ${filepath}`);

  return filepath;
}

// ============================================================
// 简便的摘要输出
// ============================================================

/**
 * 快速输出测试结果摘要（用于 CI 等场景）
 */
export function printSummary(results: TestResult[]): void {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const errors = results.filter((r) => r.status === 'error').length;
  const skipped = results.filter((r) => r.status === 'skip').length;

  const total = results.length;
  const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;

  let emoji = '✅';
  if (passRate < 100) emoji = '⚠️';
  if (passRate < 80) emoji = '❌';

  console.log(`\n${emoji} API 冒烟测试: ${passed}/${total} 通过 (${passRate}%)`);
  if (failed > 0) console.log(`  ❌ 失败: ${failed}`);
  if (errors > 0) console.log(`  💥 错误: ${errors}`);
  if (skipped > 0) console.log(`  ⏭️  跳过: ${skipped}`);
}