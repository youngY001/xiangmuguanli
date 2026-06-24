import { PrismaClient } from '@prisma/client';
import { env } from './env';
import logger from './logger';

// 构建带连接池参数的数据库URL
// connection_limit: 最大连接数（默认 num_cpus*2+1 = 45，设为25降低竞争）
// pool_timeout: 等待连接超时秒数（默认10）
const dbUrl = new URL(env.databaseUrl);
if (!dbUrl.searchParams.has('connection_limit')) {
  dbUrl.searchParams.set('connection_limit', '25');
}
if (!dbUrl.searchParams.has('pool_timeout')) {
  dbUrl.searchParams.set('pool_timeout', '10');
}

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  datasources: {
    db: {
      url: dbUrl.toString(),
    },
  },
});

/**
 * 预热数据库连接池
 * 在应用启动时执行，避免首次请求因建立连接而延迟过高
 */
export async function warmupDatabase(): Promise<void> {
  try {
    const start = Date.now();
    // 执行多个并发查询预热连接池
    await Promise.all(Array.from({ length: 5 }, () => prisma.$queryRawUnsafe('SELECT 1')));
    const elapsed = Date.now() - start;
    logger.info(`[DB] 连接池预热完成 (${elapsed}ms, pool=5)`);
  } catch (err) {
    logger.warn({ err: err }, '[DB] 连接池预热失败:');
  }
}

export default prisma;