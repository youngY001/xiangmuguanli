import dotenv from 'dotenv';
dotenv.config();

export const env = {
  port: process.env.PORT || 3001,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET 环境变量未设置，请在 .env 文件中配置'); })(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  apiKeySecret: process.env.API_KEY_SECRET || (() => { throw new Error('API_KEY_SECRET 环境变量未设置，请在 .env 文件中配置'); })(),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  internalBaseUrl: process.env.INTERNAL_BASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  githubClientId: process.env.GITHUB_CLIENT_ID || '',
  githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
  githubCallbackUrl: process.env.GITHUB_CALLBACK_URL || 'http://localhost:3001/api/auth/oauth/github/callback',
  minio: {
    endpoint: process.env.MINIO_ENDPOINT || 'localhost',
    port: parseInt(process.env.MINIO_PORT || '9000'),
    accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
    bucket: process.env.MINIO_BUCKET || 'project-files',
  },
};