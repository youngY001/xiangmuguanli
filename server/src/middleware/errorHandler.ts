import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import logger from '../config/logger';

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction): void {
  const isProduction = process.env.NODE_ENV === 'production';
  logger.error(
    { err, stack: isProduction ? undefined : err.stack },
    `Error: ${err.message || '未知错误'}`
  );

  // Prisma 已知请求错误
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002':
        res.status(409).json({
          success: false,
          error: {
            message: '数据已存在，请检查唯一字段',
            status: 409,
          },
        });
        return;
      case 'P2025':
        res.status(404).json({
          success: false,
          error: {
            message: '请求的资源不存在',
            status: 404,
          },
        });
        return;
      default:
        res.status(400).json({
          success: false,
          error: {
            message: '数据库操作失败，请检查请求数据',
            status: 400,
          },
        });
        return;
    }
  }

  // Prisma 验证错误
  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({
      success: false,
      error: {
        message: '请求数据格式不正确',
        status: 400,
      },
    });
    return;
  }

  // JWT 过期错误
  if (err instanceof TokenExpiredError) {
    res.status(401).json({
      success: false,
      error: {
        message: '认证令牌已过期',
        status: 401,
      },
    });
    return;
  }

  // JWT 错误
  if (err instanceof JsonWebTokenError) {
    res.status(401).json({
      success: false,
      error: {
        message: '认证令牌无效',
        status: 401,
      },
    });
    return;
  }

  // 通用错误
  const status = err.status || err.statusCode || 500;
  const message = err.message || '服务器内部错误';

  res.status(status).json({
    success: false,
    error: {
      message,
      status,
    },
  });
}