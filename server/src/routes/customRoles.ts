import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

/**
 * 权限常量定义
 */
export const PERMISSION_CATEGORIES = {
  '项目管理': ['create_project', 'update_project', 'delete_project', 'manage_members'],
  '任务管理': ['create_task', 'update_task', 'delete_task', 'assign_task', 'manage_task_tags'],
  '需求管理': ['create_requirement', 'update_requirement', 'delete_requirement', 'review_requirement'],
  '里程碑': ['manage_milestone'],
  'Sprint': ['manage_sprint'],
  'Wiki': ['view_wiki', 'create_wiki', 'edit_wiki', 'delete_wiki'],
  '文件': ['upload_file', 'delete_file', 'view_file'],
  '报告': ['create_report', 'manage_report_template'],
  '成员': ['invite_member', 'remove_member', 'manage_roles'],
  '工作流': ['manage_workflow'],
} as const;

export const ALL_PERMISSIONS = Object.values(PERMISSION_CATEGORIES).flat();

/**
 * GET /api/projects/:projectId/roles
 * 获取项目角色列表（含 _count 成员计数）
 */
router.get('/projects/:projectId/roles', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const roles = await prisma.customRole.findMany({
      where: { projectId },
      include: {
        _count: { select: { members: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const data = roles.map((r: any) => ({
      ...r,
      memberCount: r._count.members,
    }));

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取角色列表失败' } });
  }
});

/**
 * POST /api/projects/:projectId/roles
 * 创建角色（name, permissions JSON）
 */
router.post('/projects/:projectId/roles', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const { name, permissions } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: { message: '角色名称为必填项' } });
      return;
    }

    // 检查同名角色
    const existing = await prisma.customRole.findFirst({
      where: { projectId, name },
    });

    if (existing) {
      res.status(409).json({ success: false, error: { message: '该角色名称已存在' } });
      return;
    }

    const role = await prisma.customRole.create({
      data: {
        projectId,
        name,
        permissions: permissions || [],
      },
    });

    res.status(201).json({ success: true, data: role });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建角色失败' } });
  }
});

/**
 * PUT /api/roles/:id
 * 更新角色
 */
router.put('/roles/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { name, permissions } = req.body;

    const existing = await prisma.customRole.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '角色不存在' } });
      return;
    }

    // 如果修改了名称，检查同名
    if (name && name !== existing.name) {
      const duplicate = await prisma.customRole.findFirst({
        where: { projectId: existing.projectId, name, id: { not: id } },
      });

      if (duplicate) {
        res.status(409).json({ success: false, error: { message: '该角色名称已存在' } });
        return;
      }
    }

    const role = await prisma.customRole.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(permissions !== undefined && { permissions }),
      },
    });

    res.json({ success: true, data: role });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新角色失败' } });
  }
});

/**
 * DELETE /api/roles/:id
 * 硬删除角色，同时清除关联的 memberRoles
 */
router.delete('/roles/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const existing = await prisma.customRole.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '角色不存在' } });
      return;
    }

    // 先清除关联的 memberRoles
    await prisma.memberRole.updateMany({
      where: { customRoleId: id },
      data: { customRoleId: null },
    });

    // 硬删除角色
    await prisma.customRole.delete({
      where: { id },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除角色失败' } });
  }
});

/**
 * PUT /api/projects/:projectId/members/:userId/role
 * 设置成员角色（body: { customRoleId: string|null }）
 * upsert MemberRole 记录
 */
router.put('/projects/:projectId/members/:userId/role', async (req: Request, res: Response) => {
  try {
    const { projectId, userId } = req.params as { projectId: string; userId: string };
    const { customRoleId } = req.body;

    // 如果传了 customRoleId，验证角色存在且属于该项目
    if (customRoleId) {
      const role = await prisma.customRole.findFirst({
        where: { id: customRoleId, projectId },
      });

      if (!role) {
        res.status(404).json({ success: false, error: { message: '角色不存在或不属于该项目' } });
        return;
      }
    }

    const memberRole = await prisma.memberRole.upsert({
      where: {
        userId_projectId: {
          userId,
          projectId,
        },
      },
      create: {
        userId,
        projectId,
        customRoleId: customRoleId || null,
      },
      update: {
        customRoleId: customRoleId || null,
      },
    });

    res.json({ success: true, data: memberRole });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '设置成员角色失败' } });
  }
});

/**
 * GET /api/projects/:projectId/members
 * 获取项目成员列表（含 customRole 信息）
 */
router.get('/projects/:projectId/members', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const members = await prisma.projectMember.findMany({
      where: { projectId },
      include: {
        user: { select: { id: true, username: true, avatar: true, email: true, role: true } },
      },
    });

    // 批量获取 memberRole 信息
    const memberRoles = await prisma.memberRole.findMany({
      where: { projectId },
      include: {
        customRole: { select: { id: true, name: true, permissions: true } },
      },
    });

    const memberRoleMap = new Map(
      memberRoles.map((mr) => [mr.userId, mr.customRole])
    );

    const data = members.map((m) => ({
      ...m,
      customRole: memberRoleMap.get(m.userId) || null,
    }));

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取成员列表失败' } });
  }
});

export default router;