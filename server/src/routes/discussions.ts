import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { extractMentions } from '../utils/mentionParser';
import { pushToUsers } from '../services/socketService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// GET /api/projects/:projectId/discussions - 获取讨论列表
router.get('/projects/:projectId/discussions', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const { category, sort = 'latest', page = '1', limit = '20' } = req.query as Record<string, string>;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // 构建查询条件
    const where: any = {
      projectId,
      deletedAt: null,
    };

    if (category && ['general', 'question', 'idea', 'announcement', 'bug'].includes(category)) {
      where.category = category;
    }

    // 查询总数
    const total = await prisma.discussion.count({ where });

    // 查询讨论列表
    const discussions = await prisma.discussion.findMany({
      where,
      skip,
      take: limitNum,
      include: {
        createdBy: {
          select: {
            id: true,
            username: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            replies: {
              where: { deletedAt: null },
            },
          },
        },
      },
      // 置顶优先，然后按排序方式排序
      orderBy: sort === 'popular'
        ? [{ isPinned: 'desc' }, { replies: { _count: 'desc' } }]
        : [{ isPinned: 'desc' }, { createdAt: 'desc' }],
    });

    res.json({
      success: true,
      data: discussions,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取讨论列表失败');
    res.status(500).json({ success: false, error: { message: '获取讨论列表失败' } });
  }
});

// POST /api/projects/:projectId/discussions - 创建讨论
router.post('/projects/:projectId/discussions', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const { title, content, category } = req.body;

    if (!title || !content) {
      res.status(400).json({ success: false, error: { message: '标题和内容为必填项' } });
      return;
    }

    // 检查用户是否在项目中
    const member = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: req.user!.id } },
    });

    if (!member) {
      res.status(403).json({ success: false, error: { message: '您不是该项目成员' } });
      return;
    }

    const discussion = await prisma.discussion.create({
      data: {
        projectId,
        title,
        content,
        category: category || 'general',
        createdById: req.user!.id,
      },
      include: {
        createdBy: {
          select: { id: true, username: true, avatar: true },
        },
        _count: { select: { replies: true } },
      },
    });

    res.status(201).json({ success: true, data: discussion });
  } catch (error) {
    logger.error({ err: error }, '创建讨论失败');
    res.status(500).json({ success: false, error: { message: '创建讨论失败' } });
  }
});

// GET /api/discussions/:id - 获取讨论详情（同时增加浏览量）
router.get('/discussions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { page: replyPage = '1', limit: replyLimit = '50' } = req.query as Record<string, string>;

    const replyPageNum = parseInt(replyPage);
    const replyLimitNum = parseInt(replyLimit);
    const replySkip = (replyPageNum - 1) * replyLimitNum;

    const discussion = await prisma.discussion.findFirst({
      where: { id, deletedAt: null },
      include: {
        createdBy: {
          select: { id: true, username: true, avatar: true },
        },
        replies: {
          where: { deletedAt: null },
          include: {
            user: { select: { id: true, username: true, avatar: true } },
          },
          orderBy: { createdAt: 'asc' },
          skip: replySkip,
          take: replyLimitNum,
        },
        _count: {
          select: {
            replies: {
              where: { deletedAt: null },
            },
          },
        },
      },
    });

    if (!discussion) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 异步增加浏览量（不阻塞响应）
    prisma.discussion.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    }).catch(() => {});

    res.json({
      success: true,
      data: discussion,
      replyPagination: {
        page: replyPageNum,
        limit: replyLimitNum,
        total: discussion._count.replies,
        totalPages: Math.ceil(discussion._count.replies / replyLimitNum),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取讨论详情失败');
    res.status(500).json({ success: false, error: { message: '获取讨论详情失败' } });
  }
});

// PUT /api/discussions/:id - 更新讨论
router.put('/discussions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { title, content, category } = req.body;

    const discussion = await prisma.discussion.findUnique({ where: { id } });

    if (!discussion || discussion.deletedAt) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 检查权限：仅作者或admin可更新
    if (discussion.createdById !== req.user!.id && req.user!.role !== 'admin') {
      // 检查是否是项目管理员
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: discussion.projectId, userId: req.user!.id },
        },
      });
      if (!member || !['project_manager', 'admin'].includes(member.role)) {
        res.status(403).json({ success: false, error: { message: '您无权更新此讨论' } });
        return;
      }
    }

    const updated = await prisma.discussion.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
        ...(category !== undefined && { category }),
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, '更新讨论失败');
    res.status(500).json({ success: false, error: { message: '更新讨论失败' } });
  }
});

// DELETE /api/discussions/:id - 软删除
router.delete('/discussions/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const discussion = await prisma.discussion.findUnique({ where: { id } });

    if (!discussion || discussion.deletedAt) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 检查权限：仅作者或admin可删除
    if (discussion.createdById !== req.user!.id && req.user!.role !== 'admin') {
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: discussion.projectId, userId: req.user!.id },
        },
      });
      if (!member || !['project_manager', 'admin'].includes(member.role)) {
        res.status(403).json({ success: false, error: { message: '您无权删除此讨论' } });
        return;
      }
    }

    await prisma.discussion.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // 软删除所有回复
    await prisma.discussionReply.updateMany({
      where: { discussionId: id, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '删除讨论失败');
    res.status(500).json({ success: false, error: { message: '删除讨论失败' } });
  }
});

// PUT /api/discussions/:id/pin - 切换置顶状态
router.put('/discussions/:id/pin', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const discussion = await prisma.discussion.findUnique({ where: { id } });

    if (!discussion || discussion.deletedAt) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 检查权限：需要项目管理员权限
    const member = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: { projectId: discussion.projectId, userId: req.user!.id },
      },
    });

    if (!member || !['project_manager', 'admin'].includes(member.role)) {
      res.status(403).json({ success: false, error: { message: '需要项目管理员权限' } });
      return;
    }

    const updated = await prisma.discussion.update({
      where: { id },
      data: { isPinned: !discussion.isPinned },
    });

    res.json({ success: true, data: { isPinned: updated.isPinned } });
  } catch (error) {
    logger.error({ err: error }, '切换置顶失败');
    res.status(500).json({ success: false, error: { message: '切换置顶失败' } });
  }
});

// PUT /api/discussions/:id/resolve - 切换解决状态（仅问题和Bug分类）
router.put('/discussions/:id/resolve', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const discussion = await prisma.discussion.findUnique({ where: { id } });

    if (!discussion || discussion.deletedAt) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 仅作者、项目管理员或admin可操作
    if (discussion.createdById !== req.user!.id && req.user!.role !== 'admin') {
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: discussion.projectId, userId: req.user!.id },
        },
      });
      if (!member || !['project_manager', 'admin'].includes(member.role)) {
        res.status(403).json({ success: false, error: { message: '您无权执行此操作' } });
        return;
      }
    }

    const updated = await prisma.discussion.update({
      where: { id },
      data: { isResolved: !discussion.isResolved },
    });

    res.json({ success: true, data: { isResolved: updated.isResolved } });
  } catch (error) {
    logger.error({ err: error }, '切换解决状态失败');
    res.status(500).json({ success: false, error: { message: '切换解决状态失败' } });
  }
});

// GET /api/projects/:projectId/discussions/search - 搜索讨论
router.get('/projects/:projectId/discussions/search', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };
    const { q, page = '1', limit = '20' } = req.query as Record<string, string>;

    if (!q || q.trim().length === 0) {
      res.status(400).json({ success: false, error: { message: '搜索关键词不能为空' } });
      return;
    }

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const where: any = {
      projectId,
      deletedAt: null,
      OR: [
        { title: { contains: q.trim(), mode: 'insensitive' } },
        { content: { contains: q.trim(), mode: 'insensitive' } },
      ],
    };

    const [total, discussions] = await Promise.all([
      prisma.discussion.count({ where }),
      prisma.discussion.findMany({
        where,
        skip,
        take: limitNum,
        include: {
          createdBy: {
            select: { id: true, username: true, avatar: true },
          },
          _count: {
            select: {
              replies: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    res.json({
      success: true,
      data: discussions,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '搜索讨论失败');
    res.status(500).json({ success: false, error: { message: '搜索讨论失败' } });
  }
});

// GET /api/projects/:projectId/discussions/stats - 讨论统计
router.get('/projects/:projectId/discussions/stats', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params as { projectId: string };

    const [total, byCategory, resolved, pinned] = await Promise.all([
      prisma.discussion.count({ where: { projectId, deletedAt: null } }),
      prisma.discussion.groupBy({
        by: ['category'],
        where: { projectId, deletedAt: null },
        _count: { id: true },
      }),
      prisma.discussion.count({ where: { projectId, deletedAt: null, isResolved: true, category: { in: ['question', 'bug'] } } }),
      prisma.discussion.count({ where: { projectId, deletedAt: null, isPinned: true } }),
    ]);

    const totalQuestionAndBug = await prisma.discussion.count({
      where: { projectId, deletedAt: null, category: { in: ['question', 'bug'] } },
    });

    res.json({
      success: true,
      data: {
        total,
        pinned,
        byCategory: byCategory.reduce((acc, curr) => {
          acc[curr.category] = curr._count.id;
          return acc;
        }, {} as Record<string, number>),
        resolvedRate: totalQuestionAndBug > 0 ? Math.round((resolved / totalQuestionAndBug) * 100) : 0,
        resolved,
        totalQuestionAndBug,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '获取讨论统计失败');
    res.status(500).json({ success: false, error: { message: '获取讨论统计失败' } });
  }
});

// POST /api/discussions/:id/replies - 创建回复
router.post('/discussions/:id/replies', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { content } = req.body;

    if (!content) {
      res.status(400).json({ success: false, error: { message: '回复内容不能为空' } });
      return;
    }

    const discussion = await prisma.discussion.findFirst({
      where: { id, deletedAt: null },
      include: { project: { include: { members: true } } },
    });

    if (!discussion) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    // 检查用户是否在项目中
    const isMember = discussion.project.members.some(m => m.userId === req.user!.id);
    if (!isMember && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '您不是该项目成员' } });
      return;
    }

    const reply = await prisma.discussionReply.create({
      data: {
        discussionId: id,
        userId: req.user!.id,
        content,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    // 提取 @提及并推送通知
    const mentionedUserIds = extractMentions(content);
    if (mentionedUserIds.length > 0) {
      // 过滤掉当前用户
      const targetIds = mentionedUserIds.filter(uid => uid !== req.user!.id);
      if (targetIds.length > 0) {
        const notificationData = {
          type: 'mention',
          discussionId: id,
          replyId: reply.id,
          mentionedBy: {
            id: req.user!.id,
            username: req.user!.username,
          },
          content: `${req.user!.username} 在讨论中提及了你`,
          link: `/discussions/${id}`,
        };
        pushToUsers(targetIds, 'notification:mention', notificationData);
      }
    }

    // 创建通知给讨论作者（如果不是当前用户）
    if (discussion.createdById !== req.user!.id) {
      pushToUsers([discussion.createdById], 'notification:reply', {
        discussionId: id,
        replyId: reply.id,
        replier: {
          id: req.user!.id,
          username: req.user!.username,
        },
        content: `${req.user!.username} 回复了你的讨论 "${discussion.title}"`,
        link: `/discussions/${id}`,
      });
    }

    res.status(201).json({ success: true, data: reply });
  } catch (error) {
    logger.error({ err: error }, '创建回复失败');
    res.status(500).json({ success: false, error: { message: '创建回复失败' } });
  }
});

// PUT /api/replies/:id - 更新回复
router.put('/replies/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };
    const { content } = req.body;

    if (!content) {
      res.status(400).json({ success: false, error: { message: '回复内容不能为空' } });
      return;
    }

    const reply = await prisma.discussionReply.findUnique({ where: { id } });

    if (!reply || reply.deletedAt) {
      res.status(404).json({ success: false, error: { message: '回复不存在' } });
      return;
    }

    // 仅作者可更新
    if (reply.userId !== req.user!.id) {
      res.status(403).json({ success: false, error: { message: '您无权更新此回复' } });
      return;
    }

    const updated = await prisma.discussionReply.update({
      where: { id },
      data: { content },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, '更新回复失败');
    res.status(500).json({ success: false, error: { message: '更新回复失败' } });
  }
});

// DELETE /api/replies/:id - 软删除
router.delete('/replies/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const reply = await prisma.discussionReply.findUnique({ where: { id } });

    if (!reply || reply.deletedAt) {
      res.status(404).json({ success: false, error: { message: '回复不存在' } });
      return;
    }

    // 仅作者或项目管理员可删除
    const discussion = await prisma.discussion.findUnique({ where: { id: reply.discussionId } });
    if (!discussion) {
      res.status(404).json({ success: false, error: { message: '讨论不存在' } });
      return;
    }

    if (reply.userId !== req.user!.id && req.user!.role !== 'admin') {
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: { projectId: discussion.projectId, userId: req.user!.id },
        },
      });
      if (!member || !['project_manager', 'admin'].includes(member.role)) {
        res.status(403).json({ success: false, error: { message: '您无权删除此回复' } });
        return;
      }
    }

    await prisma.discussionReply.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '删除回复失败');
    res.status(500).json({ success: false, error: { message: '删除回复失败' } });
  }
});

export default router;
