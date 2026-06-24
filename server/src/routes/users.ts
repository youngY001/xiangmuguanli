import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import dayjs from 'dayjs';
import prisma from '../config/database';
import logger from '../config/logger';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roleAuth';
import { validatePassword } from '../utils/passwordValidator';

const router = Router();
router.use(authenticate);

// GET /api/users/monthly-goals - 获取用户月度目标数据（用于导出）
router.get('/monthly-goals', async (req: Request, res: Response) => {
  try {
    const { year, month, userId } = req.query as Record<string, string>;
    const targetUserId = userId || req.user!.id;
    
    const targetYear = parseInt(year) || dayjs().year();
    const targetMonth = parseInt(month) || dayjs().month() + 1;
    
    const startOfMonth = dayjs(`${targetYear}-${targetMonth}-01`).startOf('month').toDate();
    const endOfMonth = dayjs(`${targetYear}-${targetMonth}-01`).endOf('month').toDate();
    
    // 获取用户信息
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, username: true, employeeId: true },
    });
    
    if (!user) {
      res.status(404).json({ success: false, error: { message: '用户不存在' } });
      return;
    }
    
    // 查询该用户在指定月份有任务的所有项目
    const tasks = await prisma.task.findMany({
      where: {
        deletedAt: null,
        assignees: {
          some: { userId: targetUserId },
        },
        OR: [
          // 任务在月份期间进行
          {
            startDate: { lte: endOfMonth },
            endDate: { gte: startOfMonth },
          },
          // 或只有开始日期在月份内
          {
            startDate: { gte: startOfMonth, lte: endOfMonth },
          },
          // 或只有结束日期在月份内
          {
            endDate: { gte: startOfMonth, lte: endOfMonth },
          },
          // 或无日期但更新时间在月份内
          {
            startDate: null,
            endDate: null,
            updatedAt: { gte: startOfMonth, lte: endOfMonth },
          },
        ],
      },
      include: {
        project: { select: { id: true, name: true } },
        milestone: { select: { id: true, name: true } },
        assignees: {
          include: { user: { select: { id: true, username: true } } },
        },
      },
      orderBy: [
        { project: { name: 'asc' } },
        { startDate: 'asc' },
      ],
    });
    
    // 按项目分组
    const projectMap = new Map();
    tasks.forEach((task) => {
      const projectId = task.projectId;
      if (!projectMap.has(projectId)) {
        projectMap.set(projectId, {
          projectId,
          projectName: task.project.name,
          tasks: [],
        });
      }
      projectMap.get(projectId).tasks.push(task);
    });
    
    // 构建月度目标数据
    const monthlyGoals = Array.from(projectMap.values()).map((projectGroup: any) => {
      return {
        projectName: projectGroup.projectName,
        tasks: projectGroup.tasks.map((task: any) => ({
          id: task.id,
          title: task.title,
          description: task.description || '',
          goal: task.taskGoal || '',
          priority: task.priority,
          status: task.status,
          progress: task.progress,
          startDate: task.startDate ? dayjs(task.startDate).format('YYYY-MM-DD') : '',
          endDate: task.endDate ? dayjs(task.endDate).format('YYYY-MM-DD') : '',
          milestone: task.milestone?.name || '',
          acceptanceStandard: task.acceptanceStandard || '',
          acceptanceDate: task.acceptanceDate ? dayjs(task.acceptanceDate).format('YYYY-MM-DD') : '',
          helpers: task.helpers || [],
          taskRemark: task.taskRemark || '',
        })),
      };
    });
    
    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          username: user.username,
          employeeId: user.employeeId,
        },
        year: targetYear,
        month: targetMonth,
        monthName: `${targetYear}年${targetMonth}月`,
        projects: monthlyGoals,
        totalTasks: tasks.length,
      },
    });
  } catch (error) {
    console.error('获取月度目标失败:', error);
    res.status(500).json({ success: false, error: { message: '获取月度目标数据失败' } });
  }
});

// GET /api/users - 获取用户列表（分页）
router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '20', search } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: Record<string, unknown> = {};
    if (search) {
      where.OR = [
        { username: { contains: search } },
        { email: { contains: search } },
        { employeeId: { contains: search } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true, username: true, email: true, employeeId: true, role: true, avatar: true,
          isActive: true,
          departmentId: true, teamId: true,
          department: { select: { id: true, name: true } },
          team: { select: { id: true, name: true } },
          createdAt: true, updatedAt: true,
          systemRoles: { include: { systemRole: { select: { id: true, name: true, description: true, isSystem: true } } } }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: size,
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取用户列表失败' } });
  }
});

// GET /api/users/me - 获取当前用户完整信息（包含系统角色和权限）
router.get('/me', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true, username: true, email: true, employeeId: true, role: true, avatar: true,
        createdAt: true, updatedAt: true, isActive: true,
        systemRoles: {
          include: {
            systemRole: {
              include: {
                permissions: { include: { systemPermission: true } }
              }
            }
          }
        }
      },
    });

    if (!user) {
      res.status(404).json({ success: false, error: { message: '用户不存在' } });
      return;
    }

    const permissions = new Set<string>();
    const accessModules = new Set<string>();

    for (const ur of user.systemRoles) {
      for (const rp of ur.systemRole.permissions) {
        const perm = rp.systemPermission;
        permissions.add(`${perm.module}:${perm.action}`);
        accessModules.add(perm.module);
      }
    }

    res.json({
      success: true,
      data: {
        ...user,
        permissions: Array.from(permissions),
        accessModules: Array.from(accessModules)
      }
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取用户信息失败' } });
  }
});

// PUT /api/users/me/profile - 当前用户更新自己的个人信息
router.put('/me/profile', async (req: Request, res: Response) => {
  try {
    const { username, email, employeeId, avatar } = req.body;
    const data: Record<string, unknown> = {};

    if (username !== undefined) data.username = username;
    if (email !== undefined) data.email = email || null;
    if (employeeId !== undefined) data.employeeId = employeeId || null;
    if (avatar !== undefined) data.avatar = avatar || null;

    // 检查用户名/邮箱/工号唯一性
    if (username || email || employeeId) {
      const orConditions: Record<string, unknown>[] = [];
      if (username) orConditions.push({ username });
      if (email) orConditions.push({ email });
      if (employeeId) orConditions.push({ employeeId });

      const existingUser = await prisma.user.findFirst({
        where: {
          OR: orConditions,
          id: { not: req.user!.id },
        },
      });
      if (existingUser) {
        res.status(409).json({ success: false, error: { message: '用户名、邮箱或工号已被其他用户使用' } });
        return;
      }
    }

    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data,
      select: { id: true, username: true, email: true, employeeId: true, role: true, avatar: true, updatedAt: true },
    });

    res.json({ success: true, data: user });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新个人信息失败' } });
  }
});

// PUT /api/users/me/password - 当前用户修改密码
router.put('/me/password', async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, error: { message: '当前密码和新密码为必填项' } });
      return;
    }

    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.valid) {
      res.status(400).json({ success: false, error: { message: passwordValidation.message! } });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { password: true },
    });

    if (!user) {
      res.status(404).json({ success: false, error: { message: '用户不存在' } });
      return;
    }

    const isValid = await bcrypt.compare(currentPassword, user.password);
    if (!isValid) {
      res.status(400).json({ success: false, error: { message: '当前密码不正确' } });
      return;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { password: hashedPassword },
    });

    res.json({ success: true, data: { message: '密码修改成功' } });
  } catch {
    res.status(500).json({ success: false, error: { message: '修改密码失败' } });
  }
});

// GET /api/users/me/stats - 获取当前用户统计数据
router.get('/me/stats', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const [assignedTasks, completedTasks, timeEntries, activeProjects] = await Promise.all([
      prisma.taskAssignee.count({ where: { userId } }),
      prisma.taskAssignee.count({
        where: {
          userId,
          task: { status: 'done', deletedAt: null },
        },
      }),
      prisma.timeEntry.aggregate({
        where: { userId },
        _sum: { hours: true },
      }),
      prisma.projectMember.count({ where: { userId } }),
    ]);

    res.json({
      success: true,
      data: {
        assignedTasks,
        completedTasks,
        totalHours: Math.round((timeEntries._sum.hours || 0) * 10) / 10,
        activeProjects,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取统计数据失败' } });
  }
});

// GET /api/users/me/activities - 获取当前用户活动日志
router.get('/me/activities', async (req: Request, res: Response) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityName: true,
        createdAt: true,
      },
    });

    res.json({ success: true, data: logs });
  } catch (error) {
    logger.error({ err: error }, '获取活动日志失败:');
    res.status(500).json({ success: false, error: { message: '获取活动日志失败' } });
  }
});

// GET /api/users/:id - 获取单个用户详情
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.params.id as string },
      select: {
        id: true, username: true, email: true, employeeId: true, role: true, avatar: true,
        createdAt: true, updatedAt: true, isActive: true,
        systemRoles: { include: { systemRole: true } }
      }
    });
    if (!user) {
      res.status(404).json({ success: false, error: { message: '用户不存在' } });
      return;
    }
    res.json({ success: true, data: user });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取用户详情失败' } });
  }
});

// POST /api/users - 管理员创建新用户
router.post('/', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { username, password, role } = req.body;
    const emailRaw = req.body.email;
    const employeeIdRaw = req.body.employeeId;
    const email = (typeof emailRaw === 'string' && emailRaw.trim()) ? emailRaw.trim() : null;
    const employeeId = (typeof employeeIdRaw === 'string' && employeeIdRaw.trim()) ? employeeIdRaw.trim() : null;

    if (!username || !password) {
      res.status(400).json({ success: false, error: { message: '用户名和密码为必填项' } });
      return;
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      res.status(400).json({ success: false, error: { message: passwordValidation.message! } });
      return;
    }

    if (!email && !employeeId) {
      res.status(400).json({ success: false, error: { message: '邮箱和工号至少需要填写一项' } });
      return;
    }

    const orConditions: Record<string, unknown>[] = [{ username }];
    if (email) orConditions.push({ email });
    if (employeeId) orConditions.push({ employeeId });

    const existingUser = await prisma.user.findFirst({
      where: { OR: orConditions },
    });
    if (existingUser) {
      res.status(409).json({ success: false, error: { message: '用户名、邮箱或工号已存在' } });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { username, email, employeeId, password: hashedPassword, role: role || 'developer' },
      select: { id: true, username: true, email: true, employeeId: true, role: true, avatar: true, createdAt: true },
    });
    res.status(201).json({ success: true, data: user });
  } catch {
    res.status(500).json({ success: false, error: { message: '创建用户失败' } });
  }
});

// PUT /api/users/:id - 更新用户信息（角色、邮箱等）- 管理员操作
router.put('/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { username, email, employeeId, role, password, isActive } = req.body;
    const data: Record<string, unknown> = {};
    if (username !== undefined) {data.username = username;}
    if (email !== undefined) {data.email = email;}
    if (employeeId !== undefined) {data.employeeId = employeeId || null;}
    if (role !== undefined) {data.role = role;}
    if (isActive !== undefined) {data.isActive = isActive;}
    if (password) {
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        res.status(400).json({ success: false, error: { message: passwordValidation.message! } });
        return;
      }
      data.password = await bcrypt.hash(password, 10);
    }

    // 检查用户名/邮箱/工号唯一性
    if (username || email || employeeId) {
      const orConditions: Record<string, unknown>[] = [];
      if (username) orConditions.push({ username });
      if (email) orConditions.push({ email });
      if (employeeId) orConditions.push({ employeeId });

      const existingUser = await prisma.user.findFirst({
        where: {
          OR: orConditions,
          id: { not: req.params.id as string },
        },
      });
      if (existingUser) {
        res.status(409).json({ success: false, error: { message: '用户名、邮箱或工号已被其他用户使用' } });
        return;
      }
    }

    const user = await prisma.user.update({
      where: { id: req.params.id as string },
      data,
      select: { id: true, username: true, email: true, employeeId: true, role: true, avatar: true, updatedAt: true },
    });
    res.json({ success: true, data: user });
  } catch {
    res.status(500).json({ success: false, error: { message: '更新用户失败' } });
  }
});

// DELETE /api/users/:id - 删除用户
router.delete('/:id', requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const userId = req.params.id as string;

    // 检查用户是否有关联数据
    const [taskCount, projectMemberCount, commentCount, timeEntryCount] = await Promise.all([
      prisma.taskAssignee.count({ where: { userId } }),
      prisma.projectMember.count({ where: { userId } }),
      prisma.taskComment.count({ where: { userId } }),
      prisma.timeEntry.count({ where: { userId } }),
    ]);

    const hasAssociations = taskCount > 0 || projectMemberCount > 0 || commentCount > 0 || timeEntryCount > 0;
    if (hasAssociations) {
      const details: string[] = [];
      if (taskCount > 0) details.push(`${taskCount}个任务`);
      if (projectMemberCount > 0) details.push(`${projectMemberCount}个项目`);
      if (commentCount > 0) details.push(`${commentCount}条评论`);
      if (timeEntryCount > 0) details.push(`${timeEntryCount}条工时记录`);
      res.status(400).json({
        success: false,
        error: { message: `该用户存在关联数据（${details.join('、')}），无法删除。请先移除或转移相关数据。` },
      });
      return;
    }

    await prisma.user.delete({ where: { id: userId } });
    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除用户失败' } });
  }
});

export default router;