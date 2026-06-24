import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit, diffChanges } from '../services/auditService';
import { pushToUser, pushToUsers, pushNotification } from '../services/socketService';
import { extractMentions } from '../utils/mentionParser';
import { shouldPushNotification, shouldPushNotificationBatch } from '../services/notificationPreferenceService';
import logger from '../config/logger';

const router = Router();
router.use(authenticate);

// GET /api/projects/:projectId/defects - 获取项目缺陷列表
router.get('/projects/:projectId/defects', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const {
      page = '1', pageSize = '20', status, severity, priority,
      assignedToId, search,
    } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 20));
    const skip = (pageNum - 1) * size;

    const where: any = { projectId, deletedAt: null };
    if (status) where.status = status;
    if (severity) where.severity = severity;
    if (priority) where.priority = priority;
    if (assignedToId) where.assignedToId = assignedToId;
    if (search) where.title = { contains: search };

    const [defects, total] = await Promise.all([
      prisma.defect.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          reportedBy: { select: { id: true, username: true, avatar: true } },
          assignedTo: { select: { id: true, username: true, avatar: true } },
          requirement: { select: { id: true, title: true } },
          task: { select: { id: true, title: true, status: true } },
          tags: { include: { tag: true } },
          _count: { select: { comments: true } },
        },
      }),
      prisma.defect.count({ where }),
    ]);

    res.json({
      success: true,
      data: defects,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取缺陷列表失败' } });
  }
});

// POST /api/projects/:projectId/defects - 创建缺陷
router.post('/projects/:projectId/defects', authorize('create', 'Defect', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const {
      title, description, severity, priority, stepsToRepro, environment,
      requirementId, taskId, assignedToId, dueDate, version, tagIds,
    } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '缺陷标题为必填项' } });
      return;
    }

    const defect = await prisma.$transaction(async (tx) => {
      const created = await tx.defect.create({
        data: {
          projectId,
          title,
          description: description || null,
          severity: severity || 'medium',
          priority: priority || 'medium',
          stepsToRepro: stepsToRepro || null,
          environment: environment || null,
          requirementId: requirementId || null,
          taskId: taskId || null,
          assignedToId: assignedToId || null,
          reportedById: req.user!.id,
          dueDate: dueDate ? new Date(dueDate) : null,
          version: version || null,
        },
      });

      // 处理标签关联
      if (tagIds && Array.isArray(tagIds) && tagIds.length > 0) {
        await tx.defectTag.createMany({
          data: tagIds.map((tagId: string) => ({
            defectId: created.id,
            tagId,
          })),
        });
      }

      return created;
    });

    const fullDefect = await prisma.defect.findUnique({
      where: { id: defect.id },
      include: {
        reportedBy: { select: { id: true, username: true, avatar: true } },
        assignedTo: { select: { id: true, username: true, avatar: true } },
        requirement: { select: { id: true, title: true } },
        task: { select: { id: true, title: true, status: true } },
        tags: { include: { tag: true } },
      },
    });

    res.status(201).json({ success: true, data: fullDefect });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'defect',
      entityId: defect.id,
      entityName: title,
      projectId,
      req,
    }).catch(() => {});

    // WebSocket 通知：通知指派人 + @提及处理
    try {
      const mentionedIds = extractMentions(description || '');
      const notifyIds = mentionedIds.filter((id) => id !== req.user!.id);

      // 通知指派人
      if (assignedToId && assignedToId !== req.user!.id) {
        const assigneePrefs = await shouldPushNotification(assignedToId, 'defect_assigned');

        const assigneeNotif = await prisma.notification.create({
          data: {
            userId: assignedToId,
            title: '新缺陷分配',
            content: `您被分配了新缺陷: ${title}`,
            type: 'defect_assigned',
            link: `/projects/${projectId}`,
          },
        });

        if (assigneePrefs) {
          pushNotification(assignedToId, {
            id: assigneeNotif.id,
            title: assigneeNotif.title,
            content: assigneeNotif.content,
            type: assigneeNotif.type,
            link: assigneeNotif.link || undefined,
          });
        }

        pushToUser(assignedToId, 'defect:assigned', {
          defectId: defect.id,
          title,
          projectId,
        });
      }

      // 为被 @提及 的用户创建通知
      if (notifyIds.length > 0) {
        const mentionPrefs = await shouldPushNotificationBatch(notifyIds, 'mention');

        await prisma.notification.createMany({
          data: notifyIds.map((userId) => ({
            userId,
            title: '提及通知',
            content: `您在缺陷 "${title}" 中被提起了`,
            type: 'mention',
            link: `/projects/${projectId}`,
          })),
        });

        const mentionNotifs = await prisma.notification.findMany({
          where: {
            userId: { in: notifyIds },
            type: 'mention',
            link: `/projects/${projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: notifyIds.length,
        });
        const mentionNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

        for (const userId of notifyIds) {
          const notif = mentionNotifByUser[userId];
          if (notif && mentionPrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 缺陷创建推送失败:');
    }
  } catch {
    res.status(500).json({ success: false, error: { message: '创建缺陷失败' } });
  }
});

// GET /api/defects/:id - 获取缺陷详情（含评论分页、关联信息）
router.get('/defects/:id', async (req: Request, res: Response) => {
  try {
    const commentsPage = Math.max(1, parseInt(req.query.commentsPage as string) || 1);
    const commentsPageSize = 50;
    const commentsSkip = (commentsPage - 1) * commentsPageSize;

    const [defect, totalTopLevelComments] = await Promise.all([
      prisma.defect.findFirst({
        where: { id: req.params.id as string, deletedAt: null },
        include: {
          reportedBy: { select: { id: true, username: true, avatar: true } },
          assignedTo: { select: { id: true, username: true, avatar: true } },
          requirement: { select: { id: true, title: true, status: true } },
          task: { select: { id: true, title: true, status: true } },
          project: { select: { id: true, name: true } },
          comments: {
            where: { parentId: null },
            include: {
              user: { select: { id: true, username: true, avatar: true } },
              replies: {
                include: {
                  user: { select: { id: true, username: true, avatar: true } },
                },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'desc' },
            skip: commentsSkip,
            take: commentsPageSize,
          },
          tags: { include: { tag: true } },
        },
      }),
      prisma.defectComment.count({
        where: { defectId: req.params.id as string, parentId: null },
      }),
    ]);

    if (!defect) {
      res.status(404).json({ success: false, error: { message: '缺陷不存在' } });
      return;
    }

    res.json({
      success: true,
      data: defect,
      commentsPagination: {
        page: commentsPage,
        pageSize: commentsPageSize,
        total: totalTopLevelComments,
        totalPages: Math.ceil(totalTopLevelComments / commentsPageSize),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取缺陷详情失败' } });
  }
});

// PUT /api/defects/:id - 更新缺陷
router.put('/defects/:id', authorize('update', 'Defect'), async (req: Request, res: Response) => {
  try {
    const {
      title, description, severity, priority, status, stepsToRepro, environment,
      assignedToId, taskId, resolution, dueDate, version, fixedVersion, tagIds,
    } = req.body;

    // 查询当前缺陷信息（用于审计日志和推送）
    const existingDefect = await prisma.defect.findUnique({
      where: { id: req.params.id as string },
      select: {
        id: true, title: true, projectId: true, status: true, severity: true,
        priority: true, description: true, stepsToRepro: true, environment: true,
        assignedToId: true, taskId: true, resolution: true, dueDate: true,
        version: true, fixedVersion: true,
      },
    });

    if (!existingDefect) {
      res.status(404).json({ success: false, error: { message: '缺陷不存在' } });
      return;
    }

    const data: any = {};
    if (title !== undefined) data.title = title;
    if (description !== undefined) data.description = description;
    if (severity !== undefined) data.severity = severity;
    if (priority !== undefined) data.priority = priority;
    if (stepsToRepro !== undefined) data.stepsToRepro = stepsToRepro;
    if (environment !== undefined) data.environment = environment;
    if (assignedToId !== undefined) data.assignedToId = assignedToId;
    if (taskId !== undefined) data.taskId = taskId;
    if (resolution !== undefined) data.resolution = resolution;
    if (dueDate !== undefined) data.dueDate = dueDate ? new Date(dueDate) : null;
    if (version !== undefined) data.version = version;
    if (fixedVersion !== undefined) data.fixedVersion = fixedVersion;
    if (status !== undefined) {
      data.status = status;
      if (status === 'fixed' || status === 'verified' || status === 'closed') {
        data.resolvedAt = new Date();
      }
    }

    const defect = await prisma.$transaction(async (tx) => {
      const updated = await tx.defect.update({
        where: { id: req.params.id as string },
        data,
      });

      // 处理标签关联
      if (tagIds !== undefined) {
        await tx.defectTag.deleteMany({
          where: { defectId: req.params.id as string },
        });
        if (Array.isArray(tagIds) && tagIds.length > 0) {
          await tx.defectTag.createMany({
            data: tagIds.map((tagId: string) => ({
              defectId: req.params.id as string,
              tagId,
            })),
          });
        }
      }

      return updated;
    });

    const fullDefect = await prisma.defect.findUnique({
      where: { id: defect.id },
      include: {
        reportedBy: { select: { id: true, username: true, avatar: true } },
        assignedTo: { select: { id: true, username: true, avatar: true } },
        requirement: { select: { id: true, title: true } },
        task: { select: { id: true, title: true, status: true } },
        tags: { include: { tag: true } },
      },
    });

    res.json({ success: true, data: fullDefect });

    // 审计日志（异步）- 记录变更差异
    const changes = diffChanges(existingDefect, data);
    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'defect',
      entityId: req.params.id as string,
      entityName: existingDefect.title,
      projectId: existingDefect.projectId,
      changes,
      req,
    }).catch(() => {});

    // WebSocket 通知推送
    try {
      const notifyIds: string[] = [];

      // 通知指派人（如果指派人变更或缺陷被更新）
      if (existingDefect.assignedToId && existingDefect.assignedToId !== req.user!.id) {
        notifyIds.push(existingDefect.assignedToId);
      }
      if (assignedToId && assignedToId !== req.user!.id && assignedToId !== existingDefect.assignedToId) {
        notifyIds.push(assignedToId);
      }
      // 通知报告人
      if (existingDefect.projectId && existingDefect.title) {
        // 排除当前操作人
        const allNotifyIds = [...new Set(notifyIds)].filter((id) => id !== req.user!.id);

        if (allNotifyIds.length > 0) {
          pushToUsers(allNotifyIds, 'defect:updated', {
            defectId: req.params.id as string,
            title: existingDefect.title,
            changes: { status, priority, assignedToId },
          });

          // 批量检查通知偏好
          const prefs = await shouldPushNotificationBatch(allNotifyIds, 'defect_updated');

          await prisma.notification.createMany({
            data: allNotifyIds.map((userId) => ({
              userId,
              title: '缺陷更新',
              content: `缺陷 "${existingDefect.title}" 已更新`,
              type: 'defect_updated',
              link: `/projects/${existingDefect.projectId}`,
            })),
          });

          const notifs = await prisma.notification.findMany({
            where: {
              userId: { in: allNotifyIds },
              type: 'defect_updated',
              link: `/projects/${existingDefect.projectId}`,
            },
            orderBy: { createdAt: 'desc' },
            take: allNotifyIds.length,
          });
          const notifByUser = Object.fromEntries(notifs.map((n) => [n.userId, n]));

          for (const userId of allNotifyIds) {
            const notif = notifByUser[userId];
            if (notif && prefs[userId]) {
              pushNotification(userId, {
                id: notif.id,
                title: notif.title,
                content: notif.content,
                type: notif.type,
                link: notif.link || undefined,
              });
            }
          }
        }
      }

      // 处理 @提及
      const mentionedIds = description ? extractMentions(description) : [];
      const mentionNotifyIds = mentionedIds.filter((id) => id !== req.user!.id);

      if (mentionNotifyIds.length > 0) {
        const mentionPrefs = await shouldPushNotificationBatch(mentionNotifyIds, 'mention');

        await prisma.notification.createMany({
          data: mentionNotifyIds.map((userId) => ({
            userId,
            title: '提及通知',
            content: `您在缺陷 "${existingDefect.title}" 中被提起了`,
            type: 'mention',
            link: `/projects/${existingDefect.projectId}`,
          })),
        });

        const mentionNotifs = await prisma.notification.findMany({
          where: {
            userId: { in: mentionNotifyIds },
            type: 'mention',
            link: `/projects/${existingDefect.projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: mentionNotifyIds.length,
        });
        const mentionNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

        for (const userId of mentionNotifyIds) {
          const notif = mentionNotifByUser[userId];
          if (notif && mentionPrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 缺陷更新推送失败:');
    }
  } catch {
    res.status(500).json({ success: false, error: { message: '更新缺陷失败' } });
  }
});

// DELETE /api/defects/:id - 软删除缺陷
router.delete('/defects/:id', authorize('delete', 'Defect'), async (req: Request, res: Response) => {
  try {
    const defect = await prisma.defect.findUnique({
      where: { id: req.params.id as string },
      select: { title: true, projectId: true },
    });

    if (!defect) {
      res.status(404).json({ success: false, error: { message: '缺陷不存在' } });
      return;
    }

    await prisma.defect.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });

    // 审计日志（异步）
    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'defect',
      entityId: req.params.id as string,
      entityName: defect.title,
      projectId: defect.projectId,
      req,
    }).catch(() => {});
  } catch {
    res.status(500).json({ success: false, error: { message: '删除缺陷失败' } });
  }
});

// PATCH /api/defects/batch-update - 批量更新缺陷
router.patch('/defects/batch-update', async (req: Request, res: Response) => {
  try {
    const { defectIds, data } = req.body as {
      defectIds: string[];
      data: {
        status?: string;
        severity?: string;
        priority?: string;
        assignedToId?: string;
        resolution?: string;
        dueDate?: string;
        fixedVersion?: string;
      };
    };

    if (!defectIds || !Array.isArray(defectIds) || defectIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'defectIds 必须为非空数组' } });
      return;
    }

    if (!data || Object.keys(data).length === 0) {
      res.status(400).json({ success: false, error: { message: 'data 不能为空' } });
      return;
    }

    const { dueDate, ...updateData } = data;
    const finalData: Record<string, unknown> = { ...updateData };
    if (dueDate !== undefined) finalData.dueDate = dueDate ? new Date(dueDate) : null;

    // 如果状态变更为已解决类状态，自动设置 resolvedAt
    if (data.status && ['fixed', 'verified', 'closed'].includes(data.status)) {
      finalData.resolvedAt = new Date();
    }

    await prisma.defect.updateMany({
      where: { id: { in: defectIds }, deletedAt: null },
      data: finalData,
    });

    res.json({ success: true, data: { updatedCount: defectIds.length } });

    // 审计日志（异步）
    const defects = await prisma.defect.findMany({
      where: { id: { in: defectIds } },
      select: { id: true, title: true, projectId: true },
    });

    for (const d of defects) {
      logAudit({
        userId: req.user!.id,
        action: 'UPDATE',
        entityType: 'defect',
        entityId: d.id,
        entityName: d.title,
        projectId: d.projectId,
        req,
      }).catch(() => {});
    }
  } catch {
    res.status(500).json({ success: false, error: { message: '批量更新缺陷失败' } });
  }
});

// DELETE /api/defects/batch-delete - 批量软删除缺陷
router.delete('/defects/batch-delete', async (req: Request, res: Response) => {
  try {
    const { defectIds } = req.body as { defectIds: string[] };

    if (!defectIds || !Array.isArray(defectIds) || defectIds.length === 0) {
      res.status(400).json({ success: false, error: { message: 'defectIds 必须为非空数组' } });
      return;
    }

    const defects = await prisma.defect.findMany({
      where: { id: { in: defectIds }, deletedAt: null },
      select: { id: true, title: true, projectId: true },
    });

    await prisma.defect.updateMany({
      where: { id: { in: defectIds }, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: { deletedCount: defectIds.length } });

    // 审计日志（异步）
    for (const d of defects) {
      logAudit({
        userId: req.user!.id,
        action: 'DELETE',
        entityType: 'defect',
        entityId: d.id,
        entityName: d.title,
        projectId: d.projectId,
        req,
      }).catch(() => {});
    }
  } catch {
    res.status(500).json({ success: false, error: { message: '批量删除缺陷失败' } });
  }
});

// PUT /api/defects/:defectId/comments/:commentId - 编辑缺陷评论（仅评论作者）
router.put('/defects/:defectId/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const defectId = req.params.defectId as string;
    const commentId = req.params.commentId as string;
    const { content } = req.body;

    if (!content || !content.trim()) {
      res.status(400).json({ success: false, error: { message: '评论内容为必填项' } });
      return;
    }

    const comment = await prisma.defectComment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, defectId: true },
    });

    if (!comment) {
      res.status(404).json({ success: false, error: { message: '评论不存在' } });
      return;
    }

    if (comment.defectId !== defectId) {
      res.status(400).json({ success: false, error: { message: '评论不属于该缺陷' } });
      return;
    }

    // 仅评论作者可以编辑
    if (comment.userId !== req.user!.id) {
      res.status(403).json({ success: false, error: { message: '无权编辑此评论' } });
      return;
    }

    const updated = await prisma.defectComment.update({
      where: { id: commentId },
      data: { content: content.trim() },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ success: false, error: { message: '编辑评论失败' } });
  }
});

// DELETE /api/defects/:defectId/comments/:commentId - 删除缺陷评论（仅评论作者或管理员）
router.delete('/defects/:defectId/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const defectId = req.params.defectId as string;
    const commentId = req.params.commentId as string;

    const comment = await prisma.defectComment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, defectId: true },
    });

    if (!comment) {
      res.status(404).json({ success: false, error: { message: '评论不存在' } });
      return;
    }

    if (comment.defectId !== defectId) {
      res.status(400).json({ success: false, error: { message: '评论不属于该缺陷' } });
      return;
    }

    // 检查是否为评论作者或管理员
    const isAuthor = comment.userId === req.user!.id;
    const userSystemRoles = await prisma.userSystemRole.findMany({
      where: { userId: req.user!.id },
      include: { systemRole: { select: { name: true } } },
    });
    const isAdmin = userSystemRoles.some((sr) =>
      ['admin', 'super_admin', '系统管理员'].includes(sr.systemRole.name)
    );

    if (!isAuthor && !isAdmin) {
      res.status(403).json({ success: false, error: { message: '无权删除此评论' } });
      return;
    }

    await prisma.defectComment.delete({
      where: { id: commentId },
    });

    res.json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, error: { message: '删除评论失败' } });
  }
});

// POST /api/defects/:id/comments - 添加缺陷评论（含@提及通知）
router.post('/defects/:id/comments', async (req: Request, res: Response) => {
  try {
    const { content, parentId } = req.body;

    if (!content) {
      res.status(400).json({ success: false, error: { message: '评论内容为必填项' } });
      return;
    }

    // 验证缺陷存在
    const defect = await prisma.defect.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      select: { id: true, title: true, projectId: true, assignedToId: true, reportedById: true },
    });

    if (!defect) {
      res.status(404).json({ success: false, error: { message: '缺陷不存在' } });
      return;
    }

    // 验证父评论存在
    if (parentId) {
      const parentComment = await prisma.defectComment.findUnique({
        where: { id: parentId },
        select: { defectId: true },
      });
      if (!parentComment || parentComment.defectId !== req.params.id) {
        res.status(400).json({ success: false, error: { message: '被回复的评论不存在' } });
        return;
      }
    }

    const comment = await prisma.defectComment.create({
      data: {
        defectId: req.params.id as string,
        userId: req.user!.id,
        content,
        parentId: parentId || null,
      },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        parent: parentId
          ? { select: { id: true, userId: true, user: { select: { id: true, username: true } } } }
          : false,
      },
    });

    res.status(201).json({ success: true, data: comment });

    // WebSocket 通知：通知指派人、报告人 + @提及处理
    try {
      const relatedUserIds: string[] = [];
      if (defect.assignedToId) relatedUserIds.push(defect.assignedToId);
      if (defect.reportedById) relatedUserIds.push(defect.reportedById);

      const mentionedIds = extractMentions(content);
      const allNotifyIds = [...new Set([...relatedUserIds, ...mentionedIds])]
        .filter((id) => id !== req.user!.id);

      if (allNotifyIds.length > 0) {
        pushToUsers(allNotifyIds, 'defect:comment', {
          defectId: req.params.id as string,
          commentId: comment.id,
          content: content.length > 100 ? content.substring(0, 100) + '...' : content,
          userName: comment.user.username,
        });
      }

      // 通知指派人和报告人（排除被提及的用户避免重复通知）
      const assigneeNotifIds = relatedUserIds.filter((id) => id !== req.user!.id && !mentionedIds.includes(id));
      if (assigneeNotifIds.length > 0) {
        const assigneePrefs = await shouldPushNotificationBatch(assigneeNotifIds, 'comment_added');

        await prisma.notification.createMany({
          data: assigneeNotifIds.map((userId) => ({
            userId,
            title: '新评论',
            content: `${comment.user.username} 评论了缺陷 "${defect.title}": ${content.length > 50 ? content.substring(0, 50) + '...' : content}`,
            type: 'comment_added',
            link: `/projects/${defect.projectId}`,
          })),
        });

        const notifs = await prisma.notification.findMany({
          where: {
            userId: { in: assigneeNotifIds },
            type: 'comment_added',
            link: `/projects/${defect.projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: assigneeNotifIds.length,
        });
        const notifByUser = Object.fromEntries(notifs.map((n) => [n.userId, n]));

        for (const userId of assigneeNotifIds) {
          const notif = notifByUser[userId];
          if (notif && assigneePrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }

      // 为被 @提及 的用户创建通知
      const mentionOnlyIds = mentionedIds.filter(
        (id) => id !== req.user!.id && !relatedUserIds.includes(id)
      );
      if (mentionOnlyIds.length > 0) {
        const mentionPrefs = await shouldPushNotificationBatch(mentionOnlyIds, 'mention');

        await prisma.notification.createMany({
          data: mentionOnlyIds.map((userId) => ({
            userId,
            title: '提及通知',
            content: `${comment.user.username} 在缺陷评论中提到了您`,
            type: 'mention',
            link: `/projects/${defect.projectId}`,
          })),
        });

        const mentionNotifs = await prisma.notification.findMany({
          where: {
            userId: { in: mentionOnlyIds },
            type: 'mention',
            link: `/projects/${defect.projectId}`,
          },
          orderBy: { createdAt: 'desc' },
          take: mentionOnlyIds.length,
        });
        const mNotifByUser = Object.fromEntries(mentionNotifs.map((n) => [n.userId, n]));

        for (const userId of mentionOnlyIds) {
          const notif = mNotifByUser[userId];
          if (notif && mentionPrefs[userId]) {
            pushNotification(userId, {
              id: notif.id,
              title: notif.title,
              content: notif.content,
              type: notif.type,
              link: notif.link || undefined,
            });
          }
        }
      }

      // 回复通知
      if (parentId && comment.parent && comment.parent.userId !== req.user!.id) {
        const replyNotifPref = await shouldPushNotification(comment.parent.userId, 'comment_reply');
        const replyNotif = await prisma.notification.create({
          data: {
            userId: comment.parent.userId,
            title: '回复通知',
            content: `${comment.user.username} 回复了您的评论: ${content.length > 50 ? content.substring(0, 50) + '...' : content}`,
            type: 'comment_reply',
            link: `/projects/${defect.projectId}`,
          },
        });
        if (replyNotifPref) {
          pushNotification(comment.parent.userId, {
            id: replyNotif.id,
            title: replyNotif.title,
            content: replyNotif.content,
            type: replyNotif.type,
            link: replyNotif.link || undefined,
          });
        }
        pushToUsers([comment.parent.userId], 'defect:comment:reply', {
          defectId: req.params.id as string,
          commentId: comment.id,
          parentCommentId: parentId,
          content: content.length > 100 ? content.substring(0, 100) + '...' : content,
          userName: comment.user.username,
        });
      }
    } catch (pushError) {
      logger.error({ err: pushError }, '[Socket.IO] 缺陷评论推送失败:');
    }
  } catch {
    res.status(500).json({ success: false, error: { message: '添加评论失败' } });
  }
});

// GET /api/defects/:id/comments - 获取缺陷评论列表（分页）
router.get('/defects/:id/comments', async (req: Request, res: Response) => {
  try {
    const { page = '1', pageSize = '50' } = req.query as Record<string, string>;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const size = Math.min(100, Math.max(1, parseInt(pageSize) || 50));
    const skip = (pageNum - 1) * size;

    // 验证缺陷存在
    const defect = await prisma.defect.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      select: { id: true },
    });

    if (!defect) {
      res.status(404).json({ success: false, error: { message: '缺陷不存在' } });
      return;
    }

    const [comments, total] = await Promise.all([
      prisma.defectComment.findMany({
        where: { defectId: req.params.id as string, parentId: null },
        include: {
          user: { select: { id: true, username: true, avatar: true } },
          replies: {
            include: {
              user: { select: { id: true, username: true, avatar: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: size,
      }),
      prisma.defectComment.count({
        where: { defectId: req.params.id as string, parentId: null },
      }),
    ]);

    res.json({
      success: true,
      data: comments,
      pagination: {
        page: pageNum,
        pageSize: size,
        total,
        totalPages: Math.ceil(total / size),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '获取评论列表失败' } });
  }
});

export default router;
