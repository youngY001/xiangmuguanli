import Redis from 'ioredis';
import logger from '../config/logger';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 3,
      retryStrategy(times) {
        if (times > 5) {
          logger.warn('Redis 连接失败，重试次数已达上限，使用无缓存模式');
          return null;
        }
        return Math.min(times * 200, 2000);
      },
      lazyConnect: true,
    });

    redis.on('connect', () => logger.info('Redis 已连接'));
    redis.on('error', (err) => logger.warn('Redis 连接错误: %s', err.message));
  }
  return redis;
}

export const cacheService = {
  available: () => {
    try {
      const r = getRedis();
      return r.status === 'ready';
    } catch {
      return false;
    }
  },

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await getRedis().get(key);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  async set(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
    try {
      await getRedis().set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // 缓存写入失败静默处理
    }
  },

  async del(key: string): Promise<void> {
    try {
      await getRedis().del(key);
    } catch {
      // 静默处理
    }
  },

  async delPattern(pattern: string): Promise<number> {
    try {
      const r = getRedis();
      let totalDeleted = 0;
      let cursor = '0';
      do {
        const [nextCursor, keys] = await r.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          const deleted = await r.del(...keys);
          totalDeleted += deleted;
        }
      } while (cursor !== '0');
      return totalDeleted;
    } catch {
      return 0;
    }
  },

  async disconnect(): Promise<void> {
    if (redis) {
      await redis.quit();
      redis = null;
    }
  },

  async warmup(): Promise<void> {
    try {
      const r = getRedis();
      if (r.status !== 'ready') {
        await r.connect();
        logger.info('Redis 预热连接成功');
      }
    } catch (err) {
      logger.warn('Redis 预热连接失败，将以无缓存模式运行');
    }
  },
};

// 初始化连接
setImmediate(() => {
  cacheService.warmup();
});

export default cacheService;