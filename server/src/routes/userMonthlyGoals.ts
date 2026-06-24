import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import dayjs from 'dayjs';

const router = Router();

router.use(authenticate);

/**
 * @swagger
 * /api/users/monthly-goals:
 *   get:
 *     summary: 获取用户月度目标数据（用于导出）
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: 年份（默认当前年）
 *       - in: query
 *         name: month
 *         schema:
 *           type: integer
 *         description: 月份（默认当前月）
 *       - in: query
 *         name: userId
 *         schema:
 *           type: string
 *         description: 用户ID（不传则使用当前登录用户）
 *     responses:
 *       200:
 *         description: 月度目标数据
 */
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

export default router;
