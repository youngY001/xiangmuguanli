import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';

const router = Router();
router.use(authenticate);

// 递归检查父级链是否包含指定部门ID（循环引用校验）
async function checkCircularReference(departmentId: string, parentId: string): Promise<boolean> {
  let currentId: string | null = parentId;
  while (currentId) {
    if (currentId === departmentId) return true;
    const parent = await prisma.department.findUnique({
      where: { id: currentId },
      select: { parentId: true },
    });
    if (!parent) break;
    currentId = parent.parentId;
  }
  return false;
}

// GET /api/departments - 获取部门列表（树形结构）
router.get('/departments', async (_req: Request, res: Response) => {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        manager: { select: { id: true, username: true } },
        _count: { select: { members: true, children: true, teams: true } },
      },
    });

    res.json({ success: true, data: departments });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取部门列表失败' } });
  }
});

// POST /api/departments - 创建部门
router.post('/departments', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { name, description, parentId, managerId, sortOrder } = req.body;
    if (!name) {
      res.status(400).json({ success: false, error: { message: '部门名称为必填项' } });
      return;
    }

    // 循环引用校验：创建时 parentId 不能指向自身（虽然创建时不太可能，但做防御性检查）
    if (parentId) {
      const parentDept = await prisma.department.findUnique({ where: { id: parentId as string } });
      if (!parentDept) {
        res.status(400).json({ success: false, error: { message: '指定的父级部门不存在' } });
        return;
      }
    }

    const dept = await prisma.department.create({
      data: {
        name, description: description || null,
        parentId: parentId || null,
        managerId: managerId || null,
        sortOrder: sortOrder || 0,
      },
      include: { manager: { select: { id: true, username: true } } },
    });

    res.status(201).json({ success: true, data: dept });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建部门失败' } });
  }
});

// PUT /api/departments/:id - 更新部门
router.put('/departments/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '部门不存在' } });
      return;
    }

    const data: any = {};
    const { name, description, parentId, managerId, sortOrder } = req.body;
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (parentId !== undefined) data.parentId = parentId;
    if (managerId !== undefined) data.managerId = managerId;
    if (sortOrder !== undefined) data.sortOrder = sortOrder;

    // 循环引用校验：如果设置了 parentId，检查父级链是否包含当前部门ID
    if (parentId) {
      if (parentId === id) {
        res.status(400).json({ success: false, error: { message: '不能将部门设置为自己的子部门' } });
        return;
      }
      const isCircular = await checkCircularReference(id, parentId as string);
      if (isCircular) {
        res.status(400).json({ success: false, error: { message: '设置的父级部门会造成循环引用' } });
        return;
      }
    }

    const dept = await prisma.department.update({
      where: { id },
      data,
      include: { manager: { select: { id: true, username: true } } },
    });
    res.json({ success: true, data: dept });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新部门失败' } });
  }
});

// DELETE /api/departments/:id - 删除部门
router.delete('/departments/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.department.findUnique({
      where: { id: req.params.id as string },
      include: { _count: { select: { children: true, members: true, teams: true } } },
    });
    if (!existing) {
      res.status(404).json({ success: false, error: { message: '部门不存在' } });
      return;
    }
    if (existing._count.children > 0) {
      res.status(400).json({ success: false, error: { message: '该部门下存在子部门，请先删除或移动子部门' } });
      return;
    }
    if (existing._count.members > 0) {
      res.status(400).json({ success: false, error: { message: '该部门下存在成员，请先移除所有成员' } });
      return;
    }
    if (existing._count.teams > 0) {
      res.status(400).json({ success: false, error: { message: '该部门下存在团队，请先删除或移动相关团队' } });
      return;
    }

    await prisma.department.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除部门失败' } });
  }
});

// PUT /api/departments/:id/members - 设置部门成员
router.put('/departments/:id/members', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { userIds } = req.body;
    if (!Array.isArray(userIds)) {
      res.status(400).json({ success: false, error: { message: 'userIds 必须为数组' } });
      return;
    }

    await prisma.$transaction([
      prisma.user.updateMany({ where: { departmentId: req.params.id as string }, data: { departmentId: null } }),
      prisma.user.updateMany({ where: { id: { in: userIds } }, data: { departmentId: req.params.id as string } }),
    ]);

    res.json({ success: true, data: { memberCount: userIds.length } });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新部门成员失败' } });
  }
});

export default router;