import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import prisma from '../config/database';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import { generateAuthUrl, handleCallback } from '../services/oauthService';
import logger from '../config/logger';
import { validatePassword } from '../utils/passwordValidator';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, error: { message: '登录尝试过多，请15分钟后再试' } },
  skipSuccessfulRequests: true,
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 5, // 最多5次注册请求
  message: { success: false, error: { message: '注册请求过于频繁，请15分钟后再试' } },
});

function generateToken(userId: string, role: string, username: string): string {
  return jwt.sign({ userId, role, username }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as jwt.SignOptions);
}

router.post('/register', registerLimiter, async (req: Request, res: Response) => {
  try {
    const { email, employeeId, username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({
        success: false,
        error: { message: '用户名和密码为必填项' },
      });
      return;
    }

    if (!email && !employeeId) {
      res.status(400).json({
        success: false,
        error: { message: '邮箱和工号至少需要填写一项' },
      });
      return;
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      res.status(400).json({
        success: false,
        error: { message: passwordValidation.message! },
      });
      return;
    }

    const orConditions: Record<string, unknown>[] = [{ username }];
    if (email) orConditions.push({ email });
    if (employeeId) orConditions.push({ employeeId });

    const existingUser = await prisma.user.findFirst({
      where: { OR: orConditions },
    });

    if (existingUser) {
      res.status(409).json({
        success: false,
        error: { message: '用户名、邮箱或工号已被注册' },
      });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email: email || null,
        employeeId: employeeId || null,
        username,
        password: hashedPassword,
        role: 'developer',
      },
    });

    const token = generateToken(user.id, user.role, user.username);

    logger.info({ userId: user.id, username: user.username }, '用户注册成功');

    res.status(201).json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          employeeId: user.employeeId,
          username: user.username,
          role: user.role,
          avatar: user.avatar,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '注册失败' },
    });
  }
});

router.post('/login', loginLimiter, async (req: Request, res: Response) => {
  try {
    const { email, employeeId, password } = req.body;
    const loginId = email || employeeId;

    if (!loginId || !password) {
      res.status(400).json({
        success: false,
        error: { message: '账号（邮箱或工号）和密码为必填项' },
      });
      return;
    }

    const isEmail = loginId.includes('@');
    let user;

    if (isEmail) {
      user = await prisma.user.findUnique({ where: { email: loginId } });
    } else {
      user = await prisma.user.findUnique({ where: { employeeId: loginId } });
    }

    if (!user) {
      logger.warn({ loginId }, '登录失败：用户不存在');
      res.status(401).json({
        success: false,
        error: { message: '账号或密码不正确' },
      });
      return;
    }

    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      logger.warn({ loginId, userId: user.id }, '登录失败：密码不正确');
      res.status(401).json({
        success: false,
        error: { message: '账号或密码不正确' },
      });
      return;
    }

    const token = generateToken(user.id, user.role, user.username);

    logger.info({ userId: user.id, username: user.username }, '用户登录成功');

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          employeeId: user.employeeId,
          username: user.username,
          role: user.role,
          avatar: user.avatar,
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '登录失败' },
    });
  }
});

router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        employeeId: true,
        username: true,
        role: true,
        avatar: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        error: { message: '用户不存在' },
      });
      return;
    }

    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: { message: '获取用户信息失败' },
    });
  }
});

// ========== OAuth 路由 ==========

/**
 * GET /api/auth/oauth/:provider
 * 生成 OAuth 授权 URL 并重定向
 */
router.get('/oauth/:provider', async (req: Request, res: Response) => {
  try {
    const { provider } = req.params as { provider: string };
    const authUrl = await generateAuthUrl(provider);
    res.redirect(authUrl);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'OAuth授权失败';
    res.redirect(`${env.clientUrl}/login?error=${encodeURIComponent(errMsg)}`);
  }
});

/**
 * GET /api/auth/oauth/:provider/callback
 * OAuth 回调处理
 */
router.get('/oauth/:provider/callback', async (req: Request, res: Response) => {
  try {
    const { provider } = req.params as { provider: string };
    const { code, error: oauthError, error_description } = req.query;

    // 用户拒绝授权
    if (oauthError) {
      const msg = error_description || oauthError;
      res.redirect(`${env.clientUrl}/login?error=${encodeURIComponent(String(msg))}`);
      return;
    }

    if (!code || typeof code !== 'string') {
      res.redirect(`${env.clientUrl}/login?error=${encodeURIComponent('授权码缺失')}`);
      return;
    }

    // 获取 OAuth 用户信息
    const oauthUser = await handleCallback(provider, code);

    // 查找或创建用户
    let user = await prisma.user.findUnique({
      where: { email: oauthUser.email },
    });

    if (!user) {
      // 自动生成唯一用户名
      let username = oauthUser.username;
      const existingUsername = await prisma.user.findUnique({ where: { username } });
      if (existingUsername) {
        username = `${oauthUser.username}_${crypto.randomBytes(3).toString('hex')}`;
      }

      // 生成随机密码（OAuth 用户不需要密码登录）
      const randomPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10);

      user = await prisma.user.create({
        data: {
          email: oauthUser.email,
          username,
          password: randomPassword,
          avatar: oauthUser.avatar,
          role: 'developer',
        },
      });
    } else {
      // 更新头像（如果之前没有）
      if (!user.avatar && oauthUser.avatar) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { avatar: oauthUser.avatar },
        });
      }
    }

    // 生成 JWT token
    const token = generateToken(user.id, user.role, user.username);

    // 通过 HttpOnly Cookie 传递 token，避免在 URL 中暴露
    res.cookie('oauth_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24小时
      path: '/',
    }).redirect(`${env.clientUrl}/oauth-callback`);
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'OAuth登录失败';
    res.redirect(`${env.clientUrl}/login?error=${encodeURIComponent(errMsg)}`);
  }
});

export default router;