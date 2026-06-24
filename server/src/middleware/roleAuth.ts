import { Request, Response, NextFunction } from 'express';

/**
 * 角色权限中间件 —— 限定特定角色才可访问
 * @param roles 允许的角色列表，如 ['admin', 'pm']
 */
export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: '未认证' } });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, error: { message: '权限不足，需要 ' + roles.join('/') + ' 角色' } });
      return;
    }
    next();
  };
}