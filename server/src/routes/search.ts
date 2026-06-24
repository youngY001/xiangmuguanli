import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

interface ParsedQuery {
  text: string;
  filters: Record<string, string>;
}

function parseSearchQuery(query: string): ParsedQuery {
  const filters: Record<string, string> = {};
  const textParts: string[] = [];

  const tokens = query.split(/\s+/);
  for (const token of tokens) {
    const colonIdx = token.indexOf(':');
    if (colonIdx > 0) {
      const key = token.substring(0, colonIdx).toLowerCase();
      const value = token.substring(colonIdx + 1);
      filters[key] = value;
    } else {
      textParts.push(token);
    }
  }

  return { text: textParts.join(' '), filters };
}

const STATUS_ALIASES: Record<string, string> = {
  open: 'todo',
  todo: 'todo',
  in_progress: 'in_progress',
  inprogress: 'in_progress',
  doing: 'in_progress',
  done: 'done',
  completed: 'done',
  closed: 'done',
  blocked: 'blocked',
  pending_review: 'pending_review',
  review: 'pending_review',
  active: 'active',
  on_hold: 'on_hold',
  hold: 'on_hold',
};

const PRIORITY_ALIASES: Record<string, string> = {
  critical: 'critical',
  urgent: 'critical',
  high: 'high',
  h: 'high',
  medium: 'medium',
  med: 'medium',
  m: 'medium',
  low: 'low',
  l: 'low',
};

router.get('/', async (req: Request, res: Response) => {
  try {
    const {
      q = '',
      type = 'all',
      projectId = '',
      status = '',
      priority = '',
      assignee = '',
      label = '',
    } = req.query as Record<string, string>;
    const rawQuery = q.trim();

    if (!rawQuery) {
      res.json({
        success: true,
        data: {
          tasks: [], projects: [], requirements: [],
          wikiPages: [], files: [], discussions: [], epics: [],
        },
      });
      return;
    }

    if (rawQuery.length > 200) {
      res.status(400).json({ success: false, error: { message: '搜索关键词过长，最多200个字符' } });
      return;
    }

    const { text, filters } = parseSearchQuery(rawQuery);

    const statusFilter = status || filters.status || filters.s || '';
    const priorityFilter = priority || filters.priority || filters.p || '';
    const assigneeFilter = assignee || filters.assignee || filters.a || '';
    const typeFilter = type !== 'all' ? type : (filters.type || filters.t || 'all');
    const labelFilter = label || filters.label || filters.l || '';
    const projectFilter = projectId || filters.project || '';

    const resolvedStatus = STATUS_ALIASES[statusFilter.toLowerCase()] || statusFilter;
    const resolvedPriority = PRIORITY_ALIASES[priorityFilter.toLowerCase()] || priorityFilter;

    const isAdmin = req.user!.role === 'admin';
    const userId = req.user!.id;

    let accessibleProjectIds: string[];
    if (isAdmin) {
      const allProjects = await prisma.project.findMany({
        where: { deletedAt: null },
        select: { id: true },
      });
      accessibleProjectIds = allProjects.map((p) => p.id);
    } else {
      const memberships = await prisma.projectMember.findMany({
        where: { userId },
        select: { projectId: true },
      });
      accessibleProjectIds = memberships.map((m) => m.projectId);
    }

    if (projectFilter) {
      const pid = Array.isArray(projectFilter) ? projectFilter : [projectFilter];
      accessibleProjectIds = accessibleProjectIds.filter((id) => pid.includes(id));
    }

    if (accessibleProjectIds.length === 0) {
      res.json({
        success: true,
        data: {
          tasks: [], projects: [], requirements: [],
          wikiPages: [], files: [], discussions: [], epics: [],
        },
      });
      return;
    }

    const shouldSearchAll = typeFilter === 'all';

    let assigneeIdFilter: string | undefined;
    if (assigneeFilter) {
      if (assigneeFilter.toLowerCase() === 'me') {
        assigneeIdFilter = userId;
      } else {
        const assigneeUser = await prisma.user.findFirst({
          where: { username: { contains: assigneeFilter, mode: 'insensitive' } },
          select: { id: true },
        });
        assigneeIdFilter = assigneeUser?.id;
      }
    }

    const projectIdFilter = { projectId: { in: accessibleProjectIds } };

    const buildTextCondition = (fields: string[]) => {
      if (!text) return undefined;
      return {
        OR: fields.map((field) => ({
          [field]: { contains: text, mode: 'insensitive' as const },
        })),
      };
    };

    const taskWhere: any = {
      ...projectIdFilter,
      deletedAt: null,
      ...buildTextCondition(['title', 'description']),
      ...(resolvedStatus && { status: resolvedStatus }),
      ...(resolvedPriority && { priority: resolvedPriority }),
      ...(assigneeIdFilter && {
        assignees: { some: { userId: assigneeIdFilter } },
      }),
      ...(labelFilter && {
        tags: { some: { tag: { name: { contains: labelFilter, mode: 'insensitive' } } } },
      }),
    };

    const reqWhere: any = {
      ...projectIdFilter,
      deletedAt: null,
      ...buildTextCondition(['title', 'description']),
      ...(resolvedStatus && { status: resolvedStatus }),
      ...(resolvedPriority && { priority: resolvedPriority }),
    };

    const [
      tasks,
      projects,
      requirements,
      wikiPages,
      files,
      discussions,
      epics,
    ] = await Promise.all([
      shouldSearchAll || typeFilter === 'task'
        ? prisma.task.findMany({
            where: taskWhere,
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              updatedAt: true,
              assignees: { select: { user: { select: { id: true, username: true, avatar: true } } } },
              project: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'project'
        ? prisma.project.findMany({
            where: {
              id: { in: accessibleProjectIds },
              deletedAt: null,
              ...buildTextCondition(['name', 'description']),
            },
            select: {
              id: true, name: true, status: true, updatedAt: true,
              _count: { select: { tasks: true, requirements: true, members: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'requirement'
        ? prisma.requirement.findMany({
            where: reqWhere,
            select: {
              id: true,
              title: true,
              status: true,
              priority: true,
              updatedAt: true,
              project: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'wiki'
        ? prisma.wikiPage.findMany({
            where: {
              ...projectIdFilter,
              ...buildTextCondition(['title', 'content']),
            },
            select: {
              id: true, title: true, projectId: true, updatedAt: true,
              project: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'file'
        ? prisma.fileRecord.findMany({
            where: {
              ...projectIdFilter,
              deletedAt: null,
              ...buildTextCondition(['originalName', 'fileName']),
            },
            select: {
              id: true, originalName: true, mimeType: true, size: true, projectId: true, createdAt: true,
              project: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { createdAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'discussion'
        ? prisma.discussion.findMany({
            where: {
              ...projectIdFilter,
              ...buildTextCondition(['title', 'content']),
            },
            select: {
              id: true, title: true, projectId: true, updatedAt: true,
              project: { select: { id: true, name: true } },
              _count: { select: { replies: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),

      shouldSearchAll || typeFilter === 'epic'
        ? prisma.epic.findMany({
            where: {
              ...projectIdFilter,
              ...buildTextCondition(['title', 'description']),
            },
            select: {
              id: true, title: true, status: true, projectId: true, updatedAt: true,
              project: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : ([] as any[]),
    ]);

    res.json({
      success: true,
      data: {
        tasks: (tasks || []).map((t: any) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          projectId: t.project?.id || t.projectId,
          projectName: t.project?.name || '',
          assigneeName: t.assignees?.[0]?.user?.username || '',
          updatedAt: t.updatedAt,
        })),
        projects: (projects || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          taskCount: p._count?.tasks || 0,
          requirementCount: p._count?.requirements || 0,
          memberCount: p._count?.members || 0,
          updatedAt: p.updatedAt,
        })),
        requirements: (requirements || []).map((r: any) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          priority: r.priority,
          projectId: r.project?.id || r.projectId,
          projectName: r.project?.name || '',
          updatedAt: r.updatedAt,
        })),
        wikiPages: (wikiPages || []).map((w: any) => ({
          id: w.id,
          title: w.title,
          projectId: w.projectId,
          projectName: w.project?.name || '',
          updatedAt: w.updatedAt,
        })),
        files: (files || []).map((f: any) => ({
          id: f.id,
          originalName: f.originalName,
          mimeType: f.mimeType,
          size: f.size,
          projectId: f.projectId,
          projectName: f.project?.name || '',
          createdAt: f.createdAt,
        })),
        discussions: (discussions || []).map((d: any) => ({
          id: d.id,
          title: d.title,
          projectId: d.projectId,
          projectName: d.project?.name || '',
          commentCount: d._count?.replies || 0,
          updatedAt: d.updatedAt,
        })),
        epics: (epics || []).map((e: any) => ({
          id: e.id,
          title: e.title,
          status: e.status,
          projectId: e.projectId,
          projectName: e.project?.name || '',
          updatedAt: e.updatedAt,
        })),
      },
    });
  } catch (error: any) {
    logger.error({ err: error }, '[Search] 搜索失败:');
    res.status(500).json({ success: false, error: { message: '搜索失败' } });
  }
});

router.get('/suggestions', async (req: Request, res: Response) => {
  try {
    const { q = '' } = req.query as Record<string, string>;
    const keyword = q.trim();

    if (!keyword || keyword.length < 2) {
      res.json({ success: true, data: [] });
      return;
    }

    const isAdmin = req.user!.role === 'admin';
    const userId = req.user!.id;

    let accessibleProjectIds: string[];
    if (isAdmin) {
      const allProjects = await prisma.project.findMany({ where: { deletedAt: null }, select: { id: true } });
      accessibleProjectIds = allProjects.map((p) => p.id);
    } else {
      const memberships = await prisma.projectMember.findMany({ where: { userId }, select: { projectId: true } });
      accessibleProjectIds = memberships.map((m) => m.projectId);
    }

    const [tasks, projects] = await Promise.all([
      prisma.task.findMany({
        where: {
          projectId: { in: accessibleProjectIds },
          deletedAt: null,
          title: { contains: keyword, mode: 'insensitive' },
        },
        select: { id: true, title: true, status: true, project: { select: { name: true } } },
        take: 5,
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.project.findMany({
        where: {
          id: { in: accessibleProjectIds },
          deletedAt: null,
          name: { contains: keyword, mode: 'insensitive' },
        },
        select: { id: true, name: true, status: true },
        take: 3,
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    const suggestions = [
      ...projects.map((p) => ({ id: p.id, type: 'project' as const, title: p.name, status: p.status, projectName: '' })),
      ...tasks.map((t) => ({ id: t.id, type: 'task' as const, title: t.title, status: t.status, projectName: t.project?.name || '' })),
    ];

    res.json({ success: true, data: suggestions });
  } catch (error: any) {
    logger.error({ err: error }, '[Search] 搜索建议失败:');
    res.status(500).json({ success: false, error: { message: '获取搜索建议失败' } });
  }
});

export default router;
