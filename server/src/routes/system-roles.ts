import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { SystemModule } from '@prisma/client';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

router.get('/', async (req: Request, res: Response) => {
  try {
    const roles = await prisma.systemRole.findMany({
      include: {
        _count: { select: { users: true } },
        permissions: { include: { systemPermission: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({ success: true, data: roles });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 获取列表失败:');
    res.status(500).json({ success: false, error: { message: '获取系统角色列表失败' } });
  }
});

router.get('/permissions', async (req: Request, res: Response) => {
  try {
    const permissions = await prisma.systemPermission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }]
    });

    const grouped = permissions.reduce((acc, perm) => {
      if (!acc[perm.module]) {
        acc[perm.module] = [];
      }
      acc[perm.module].push(perm);
      return acc;
    }, {} as Record<string, typeof permissions>);

    res.json({ success: true, data: { grouped, all: permissions } });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 获取权限失败:');
    res.status(500).json({ success: false, error: { message: '获取权限列表失败' } });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const role = await prisma.systemRole.findUnique({
      where: { id },
      include: {
        permissions: { include: { systemPermission: true } },
        users: { include: { user: { select: { id: true, username: true, avatar: true } } } }
      }
    });

    if (!role) {
      return res.status(404).json({ success: false, error: { message: '角色不存在' } });
    }

    res.json({ success: true, data: role });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 获取详情失败:');
    res.status(500).json({ success: false, error: { message: '获取角色详情失败' } });
  }
});

router.post('/', authorize('manage', 'Role'), async (req: Request, res: Response) => {
  try {
    const { name, description, permissionIds } = req.body;

    if (!name?.trim()) {
      return res.status(400).json({ success: false, error: { message: '角色名称为必填项' } });
    }

    const existing = await prisma.systemRole.findUnique({ where: { name } });
    if (existing) {
      return res.status(409).json({ success: false, error: { message: '角色名称已存在' } });
    }

    const role = await prisma.$transaction(async (tx) => {
      const newRole = await tx.systemRole.create({
        data: {
          name,
          description: description || null,
          isSystem: false
        }
      });

      if (permissionIds?.length > 0) {
        await tx.systemRolePermission.createMany({
          data: permissionIds.map((permId: string) => ({
            systemRoleId: newRole.id,
            systemPermissionId: permId
          }))
        });
      }

      return tx.systemRole.findUnique({
        where: { id: newRole.id },
        include: { permissions: { include: { systemPermission: true } } }
      });
    });

    res.status(201).json({ success: true, data: role });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 创建失败:');
    res.status(500).json({ success: false, error: { message: '创建系统角色失败' } });
  }
});

router.put('/:id', authorize('manage', 'Role'), async (req: Request, res: Response) => {
  try {
    const { name, description, permissionIds } = req.body;
    const roleId = req.params.id as string;

    const existing = await prisma.systemRole.findUnique({ where: { id: roleId } });
    if (!existing) {
      return res.status(404).json({ success: false, error: { message: '角色不存在' } });
    }

    if (existing.isSystem) {
      return res.status(403).json({ success: false, error: { message: '系统预设角色不可修改' } });
    }

    if (name && name !== existing.name) {
      const duplicate = await prisma.systemRole.findFirst({
        where: { name, id: { not: roleId } }
      });
      if (duplicate) {
        return res.status(409).json({ success: false, error: { message: '角色名称已存在' } });
      }
    }

    const role = await prisma.$transaction(async (tx) => {
      await tx.systemRole.update({
        where: { id: roleId },
        data: {
          ...(name !== undefined && { name }),
          ...(description !== undefined && { description }),
        }
      });

      if (permissionIds !== undefined) {
        await tx.systemRolePermission.deleteMany({ where: { systemRoleId: roleId } });

        if (permissionIds.length > 0) {
          await tx.systemRolePermission.createMany({
            data: permissionIds.map((permId: string) => ({
              systemRoleId: roleId,
              systemPermissionId: permId
            }))
          });
        }
      }

      return tx.systemRole.findUnique({
        where: { id: roleId },
        include: { permissions: { include: { systemPermission: true } } }
      });
    });

    res.json({ success: true, data: role });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 更新失败:');
    res.status(500).json({ success: false, error: { message: '更新系统角色失败' } });
  }
});

router.delete('/:id', authorize('manage', 'Role'), async (req: Request, res: Response) => {
  try {
    const roleId = req.params.id as string;

    const role = await prisma.systemRole.findUnique({ where: { id: roleId } });
    if (!role) {
      return res.status(404).json({ success: false, error: { message: '角色不存在' } });
    }

    if (role.isSystem) {
      return res.status(403).json({ success: false, error: { message: '系统预设角色不可删除' } });
    }

    const userCount = await prisma.userSystemRole.count({ where: { systemRoleId: roleId } });
    if (userCount > 0) {
      return res.status(400).json({ success: false, error: { message: `有 ${userCount} 个用户正在使用此角色，无法删除` } });
    }

    await prisma.systemRole.delete({ where: { id: roleId } });

    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 删除失败:');
    res.status(500).json({ success: false, error: { message: '删除系统角色失败' } });
  }
});

router.put('/:userId/system-roles', authorize('manage', 'User'), async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;
    const { systemRoleIds } = req.body;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ success: false, error: { message: '用户不存在' } });
    }

    await prisma.$transaction(async (tx) => {
      await tx.userSystemRole.deleteMany({ where: { userId } });

      if (systemRoleIds?.length > 0) {
        await tx.userSystemRole.createMany({
          data: systemRoleIds.map((roleId: string) => ({
            userId,
            systemRoleId: roleId
          }))
        });
      }
    });

    const userWithRoles = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        systemRoles: { include: { systemRole: true } }
      }
    });

    res.json({ success: true, data: userWithRoles });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 分配角色失败:');
    res.status(500).json({ success: false, error: { message: '分配系统角色失败' } });
  }
});

router.get('/:userId/access-modules', async (req: Request, res: Response) => {
  try {
    const userId = req.params.userId as string;

    const userRoles = await prisma.userSystemRole.findMany({
      where: { userId },
      include: {
        systemRole: {
          include: { permissions: { include: { systemPermission: true } } }
        }
      }
    });

    const modules = new Set<SystemModule>();

    for (const ur of userRoles) {
      for (const rp of ur.systemRole.permissions) {
        modules.add(rp.systemPermission.module);
      }
    }

    res.json({ success: true, data: Array.from(modules) });
  } catch (error) {
    logger.error({ err: error }, '[SystemRoles] 获取访问模块失败:');
    res.status(500).json({ success: false, error: { message: '获取用户访问模块失败' } });
  }
});

export default router;
