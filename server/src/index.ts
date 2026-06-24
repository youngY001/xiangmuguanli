import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import compression from 'compression';
import dotenv from 'dotenv';
import http from 'http';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { initSocketIO, shutdownSocketIO } from './services/socketService';
import { initMinio } from './services/minioService';
import { initLocalStorage } from './services/localStorageService';
import { initScheduler } from './services/schedulerService';
import { initEmailFromDb } from './services/emailService';
import cacheService from './services/cacheService';
import prisma from './config/database';
import { warmupDatabase } from './config/database';
import { ensureDefaultWorkflow } from './utils/defaultWorkflow';
import logger from './config/logger';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || '0.0.0.0';

// Swagger 配置
const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: '项目管理器 API',
      version: '1.0.0',
      description: '项目管理器后端 API 文档',
    },
    servers: [
      {
        url: process.env.API_URL || `http://localhost:${PORT}`,
        description: '开发服务器',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
  },
  apis: ['./src/routes/*.ts', './src/routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Swagger UI - 仅在非生产环境启用，避免暴露 API 结构
if (process.env.NODE_ENV !== 'production') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customSiteTitle: '项目管理器 API 文档',
    customCss: '.swagger-ui .topbar { display: none }',
    swaggerOptions: {
      persistAuthorization: true,
    },
  }));

  // 提供 swagger.json
  app.get('/api-docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });

  logger.info('Swagger 文档已挂载到 /api-docs');
} else {
  logger.info('Swagger 文档已在生产环境禁用');
}

// ============ 公开端点（不可受速率限制影响） ============
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  message: { success: false, error: { message: '请求过于频繁，请稍后再试' } },
  skip: (req) => req.path === '/api/health',
});

app.use(limiter);
const corsOrigins = (process.env.CLIENT_URL || 'http://localhost:3000').split(',').map(s => s.trim());
app.use(cors({ 
  origin: (origin, callback) => {
    // 允许没有 origin 的请求（如 Postman、curl）
    if (!origin) return callback(null, true);
    // 检查是否在允许的 origins 列表中
    if (corsOrigins.includes(origin) || 
        // 允许本地网络 IP（192.168.x.x, 10.x.x.x, 172.16-31.x.x）
        origin.match(/^http:\/\/(192\.168|10|172\.(1[6-9]|2[0-9]|3[01]))\.\d+\.\d+(:\d+)?$/) ||
        origin.match(/^http:\/\/localhost(:\d+)?$/) ||
        origin.match(/^http:\/\/127\.0\.0\.1(:\d+)?$/)) {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true 
}));
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:"],
    },
  },
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(compression());

// HTTP 请求日志中间件
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info({
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration: `${duration}ms`,
    });
  });
  next();
});

app.use('/api', routes);

app.use(errorHandler);

// 使用 http.createServer 创建 HTTP 服务器，以便 Socket.IO 可以挂载
const server = http.createServer(app);

// 初始化 Socket.IO
initSocketIO(server);

server.listen(PORT, HOST, async () => {
  logger.info({ port: PORT }, 'Server started');

  // 预热数据库连接池（解决首次请求P99延迟过高问题）
  await warmupDatabase();

  // 初始化 MinIO（非阻塞，失败不影响其他功能）
  initMinio().catch((err) => {
    logger.warn({ err }, '[MinIO] 初始化跳过');
  });

  // 初始化本地文件存储（作为 MinIO 不可用时的降级方案）
  initLocalStorage();

  // 从数据库加载配置到环境变量（OAuth、SMTP），然后初始化邮件服务
  try {
    const configs = await prisma.systemSettings.findMany({
      where: { category: { in: ['oauth', 'smtp'] } },
    });
    for (const cfg of configs) {
      if (cfg.key.startsWith('oauth.')) {
        const parts = cfg.key.split('.');
        if (parts.length >= 3) {
          const provider = parts[1].toUpperCase();
          const field = parts[2];
          const envKey = `${provider}_${field.toUpperCase()}`;
          if (!process.env[envKey]) {
            process.env[envKey] = cfg.value;
          }
        }
      } else if (cfg.key.startsWith('smtp.')) {
        const field = cfg.key.replace('smtp.', '');
        const envKey = `SMTP_${field.toUpperCase()}`;
        if (!process.env[envKey]) {
          process.env[envKey] = cfg.value;
        }
      }
    }
    logger.info({ count: configs.length }, '[Config] 从数据库加载配置完成');

    // 用 DB 中的 SMTP 配置初始化邮件服务
    await initEmailFromDb();
  } catch (err) {
    logger.warn({ err }, '[Config] 数据库配置加载跳过');
  }

  // 初始化定时任务调度器
  initScheduler().catch((err) => {
    logger.error({ err }, '[Scheduler] 初始化失败');
  });

  // 确保所有现有项目都有默认工作流
  try {
    const projects = await prisma.project.findMany({ select: { id: true } });
    for (const project of projects) {
      await ensureDefaultWorkflow(project.id);
    }
    logger.info({ count: projects.length }, '[Workflow] 默认工作流检查完成');
  } catch (err) {
    logger.error({ err }, '[Workflow] 默认工作流初始化失败');
  }
});

// ============ 优雅关闭处理 ============
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully...');
  shutdownSocketIO();
  await cacheService.disconnect();
  await prisma.$disconnect();
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  // 10秒超时强制退出
  setTimeout(() => process.exit(1), 10000);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully...');
  shutdownSocketIO();
  await cacheService.disconnect();
  await prisma.$disconnect();
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
});