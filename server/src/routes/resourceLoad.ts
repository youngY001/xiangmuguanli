import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

// GET /api/projects/:projectId/resource-load - 获取项目资源负载
router.get('/projects/:projectId/resource-load', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;

    // 查询项目下所有非已完成任务的指派关系
    const tasks = await prisma.task.findMany({
      where: {
        projectId,
        status: { not: 'done' },
      },
      select: {
        id: true,
        title: true,
        status: true,
        estimatedHours: true,
        assignees: {
          select: {
            user: { select: { id: true, username: true, avatar: true } },
          },
        },
      },
    });

    // 按用户聚合负载
    const userMap = new Map<string, {
      id: string;
      username: string;
      avatar: string | null;
      tasks: Array<{ id: string; title: string; status: string; estimatedHours: number | null }>;
      totalHours: number;
      taskCount: number;
    }>();

    for (const task of tasks) {
      for (const assignee of task.assignees) {
        const u = assignee.user;
        if (!userMap.has(u.id)) {
          userMap.set(u.id, {
            id: u.id,
            username: u.username,
            avatar: u.avatar,
            tasks: [],
            totalHours: 0,
            taskCount: 0,
          });
        }
        const entry = userMap.get(u.id)!;
        entry.tasks.push({
          id: task.id,
          title: task.title,
          status: task.status,
          estimatedHours: task.estimatedHours,
        });
        entry.totalHours += task.estimatedHours || 0;
        entry.taskCount += 1;
      }
    }

    const members = Array.from(userMap.values()).sort((a, b) => b.totalHours - a.totalHours);

    res.json({
      success: true,
      data: {
        members,
        threshold: 40,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取资源负载失败' } });
  }
});

export default router;