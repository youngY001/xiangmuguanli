import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { logAudit } from '../services/auditService';

const router = Router();

router.use(authenticate);

// ============ 类型定义 ============

interface WikiTreeNode {
  id: string;
  title: string;
  parentId: string | null;
  sortOrder: number;
  isPinned: boolean;
  children: WikiTreeNode[];
}

// ============ 递归构建 Wiki 树 ============

function buildWikiTree(pages: Array<{
  id: string;
  title: string;
  parentId: string | null;
  sortOrder: number;
  isPinned: boolean;
}>): WikiTreeNode[] {
  const map = new Map<string, WikiTreeNode>();
  const roots: WikiTreeNode[] = [];

  for (const page of pages) {
    map.set(page.id, {
      id: page.id,
      title: page.title,
      parentId: page.parentId,
      sortOrder: page.sortOrder,
      isPinned: page.isPinned,
      children: [],
    });
  }

  for (const page of pages) {
    const node = map.get(page.id)!;
    if (page.parentId && map.has(page.parentId)) {
      map.get(page.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortChildren = (nodes: WikiTreeNode[]) => {
    // 置顶优先，然后按 sortOrder
    nodes.sort((a, b) => {
      if (a.isPinned !== b.isPinned) {return a.isPinned ? -1 : 1;}
      return a.sortOrder - b.sortOrder;
    });
    for (const node of nodes) {
      sortChildren(node.children);
    }
  };
  sortChildren(roots);

  return roots;
}

// ============ 创建版本快照 ============

async function createVersion(pageId: string, title: string, content: string, contentHtml: string | null, userId: string): Promise<void> {
  const lastVersion = await prisma.wikiVersion.findFirst({
    where: { pageId },
    orderBy: { version: 'desc' },
    select: { version: true },
  });
  const nextVersion = (lastVersion?.version ?? 0) + 1;

  await prisma.wikiVersion.create({
    data: {
      pageId,
      title,
      content,
      contentHtml,
      version: nextVersion,
      createdById: userId,
    },
  });

  // 限制每个页面最多保留 50 个版本
  const excessVersions = await prisma.wikiVersion.findMany({
    where: { pageId },
    orderBy: { version: 'desc' },
    skip: 50,
    select: { id: true },
  });
  if (excessVersions.length > 0) {
    await prisma.wikiVersion.deleteMany({
      where: { id: { in: excessVersions.map((v) => v.id) } },
    });
  }
}

// =========================================
//  GET /api/projects/:projectId/wiki
//  获取项目 Wiki 页面树（侧边导航用，含搜索）
// =========================================

router.get('/projects/:projectId/wiki', async (req: Request, res: Response) => {
  try {
    const { search } = req.query;

    if (search && typeof search === 'string' && search.trim()) {
      // 全文搜索
      const pages = await prisma.wikiPage.findMany({
        where: {
          projectId: req.params.projectId as string,
          deletedAt: null,
          OR: [
            { title: { contains: search.trim(), mode: 'insensitive' } },
            { content: { contains: search.trim(), mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
        },
        orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
        take: 20,
      });

      res.json({ success: true, data: [{ id: '__search__', title: `搜索结果 (${pages.length})`, parentId: null, sortOrder: -1, isPinned: false, children: pages.map((p) => ({ id: p.id, title: p.title, parentId: '__search__', sortOrder: 0, isPinned: false, children: [] })) }] });
      return;
    }

    const pages = await prisma.wikiPage.findMany({
      where: {
        projectId: req.params.projectId as string,
        deletedAt: null,
      },
      select: {
        id: true,
        title: true,
        parentId: true,
        sortOrder: true,
        isPinned: true,
      },
      orderBy: { sortOrder: 'asc' },
    });

    const tree = buildWikiTree(pages);

    res.json({ success: true, data: tree });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取Wiki页面树失败' } });
  }
});

// =========================================
//  GET /api/wiki/:id
//  获取 Wiki 页面详情（含版本数量）
// =========================================

router.get('/wiki/:id', async (req: Request, res: Response) => {
  try {
    const page = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        updatedBy: { select: { id: true, username: true, avatar: true } },
        parent: { select: { id: true, title: true } },
        children: {
          where: { deletedAt: null },
          select: { id: true, title: true },
          orderBy: [{ isPinned: 'desc' }, { sortOrder: 'asc' }],
        },
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          select: { version: true },
        },
      },
    });

    if (!page) {
      res.status(404).json({ success: false, error: { message: 'Wiki页面不存在' } });
      return;
    }

    // 异步更新浏览次数
    prisma.wikiPage.update({
      where: { id: page.id },
      data: { viewCount: { increment: 1 } },
    }).catch(() => {});

    // 获取版本总数
    const versionCount = await prisma.wikiVersion.count({
      where: { pageId: page.id },
    });

    res.json({
      success: true,
      data: {
        ...page,
        versionCount,
        currentVersion: page.versions[0]?.version ?? 0,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取Wiki页面详情失败' } });
  }
});

// =========================================
//  GET /api/wiki/:id/versions
//  获取页面版本历史
// =========================================

router.get('/wiki/:id/versions', async (req: Request, res: Response) => {
  try {
    const page = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      select: { id: true },
    });

    if (!page) {
      res.status(404).json({ success: false, error: { message: 'Wiki页面不存在' } });
      return;
    }

    const versions = await prisma.wikiVersion.findMany({
      where: { pageId: req.params.id as string },
      select: {
        id: true,
        version: true,
        title: true,
        createdById: true,
        createdAt: true,
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { version: 'desc' },
    });

    res.json({ success: true, data: versions });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取版本历史失败' } });
  }
});

// =========================================
//  GET /api/wiki/:id/versions/:versionId
//  获取特定版本的内容
// =========================================

router.get('/wiki/:id/versions/:versionId', async (req: Request, res: Response) => {
  try {
    const version = await prisma.wikiVersion.findFirst({
      where: {
        id: req.params.versionId as string,
        pageId: req.params.id as string,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    if (!version) {
      res.status(404).json({ success: false, error: { message: '版本不存在' } });
      return;
    }

    res.json({ success: true, data: version });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '获取版本内容失败' } });
  }
});

// =========================================
//  POST /api/projects/:projectId/wiki
//  创建 Wiki 页面
// =========================================

router.post('/projects/:projectId/wiki', authorize('create', 'Wiki', { requireProjectMember: true }), async (req: Request, res: Response) => {
  try {
    const { title, content, contentHtml, parentId } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '页面标题为必填项' } });
      return;
    }

    const maxSort = await prisma.wikiPage.findFirst({
      where: {
        projectId: req.params.projectId as string,
        parentId: parentId || null,
        deletedAt: null,
      },
      orderBy: { sortOrder: 'desc' },
      select: { sortOrder: true },
    });

    const page = await prisma.wikiPage.create({
      data: {
        projectId: req.params.projectId as string,
        title,
        content: content || '',
        contentHtml: contentHtml || null,
        parentId: parentId || null,
        sortOrder: (maxSort?.sortOrder ?? -1) + 1,
        createdById: req.user!.id,
        updatedById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    // 创建初始版本
    await createVersion(page.id, title, content || '', contentHtml || null, req.user!.id);

    res.status(201).json({ success: true, data: page });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'wiki',
      entityId: page.id,
      entityName: title,
      projectId: req.params.projectId as string,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '创建Wiki页面失败' } });
  }
});

// =========================================
//  PUT /api/wiki/:id
//  更新 Wiki 页面（自动创建版本快照）
// =========================================

router.put('/wiki/:id', authorize('update', 'Wiki'), async (req: Request, res: Response) => {
  try {
    const { title, content, contentHtml, parentId, isPinned } = req.body;

    const existing = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Wiki页面不存在' } });
      return;
    }

    // 如果内容有变更，先创建版本快照
    if (content !== undefined && content !== existing.content) {
      await createVersion(existing.id, existing.title, existing.content, existing.contentHtml, req.user!.id);
    }

    const page = await prisma.wikiPage.update({
      where: { id: req.params.id as string },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
        ...(contentHtml !== undefined && { contentHtml }),
        ...(parentId !== undefined && { parentId: parentId || null }),
        ...(isPinned !== undefined && { isPinned }),
        updatedById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        updatedBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: page });

    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'wiki',
      entityId: req.params.id as string,
      entityName: page.title,
      projectId: page.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '更新Wiki页面失败' } });
  }
});

// =========================================
//  PUT /api/wiki/:id/reorder
//  重新排序 Wiki 页面（拖拽）
//  接收 body: { newParentId?: string | null, newIndex: number }
// =========================================

router.put('/wiki/:id/reorder', authorize('update', 'Wiki'), async (req: Request, res: Response) => {
  try {
    const { newParentId, newIndex } = req.body;

    const page = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!page) {
      res.status(404).json({ success: false, error: { message: 'Wiki页面不存在' } });
      return;
    }

    // 获取同级兄弟页面
    const siblings = await prisma.wikiPage.findMany({
      where: {
        projectId: page.projectId,
        parentId: newParentId !== undefined ? (newParentId || null) : page.parentId,
        deletedAt: null,
        NOT: { id: page.id },
      },
      orderBy: { sortOrder: 'asc' },
    });

    // 插入到目标位置
    const insertIndex = Math.min(Math.max(0, newIndex ?? siblings.length), siblings.length);
    const reordered = [
      ...siblings.slice(0, insertIndex),
      { id: page.id },
      ...siblings.slice(insertIndex),
    ];

    // 批量更新 sortOrder
    await Promise.all(
      reordered.map((s, i) =>
        prisma.wikiPage.update({
          where: { id: s.id },
          data: {
            sortOrder: i,
            ...(newParentId !== undefined ? { parentId: newParentId || null } : {}),
          },
        }),
      ),
    );

    res.json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '重新排序失败' } });
  }
});

// =========================================
//  POST /api/wiki/:id/restore
//  恢复软删除的 Wiki 页面
// =========================================

router.post('/wiki/:id/restore', authorize('update', 'Wiki'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: { not: null } },
      select: { id: true, title: true, projectId: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '未找到已删除的Wiki页面' } });
      return;
    }

    const page = await prisma.wikiPage.update({
      where: { id: existing.id },
      data: { deletedAt: null, updatedById: req.user!.id },
    });

    res.json({ success: true, data: page });

    logAudit({
      userId: req.user!.id,
      action: 'RESTORE',
      entityType: 'wiki',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '恢复Wiki页面失败' } });
  }
});

// =========================================
//  DELETE /api/wiki/:id
//  软删除 Wiki 页面
// =========================================

router.delete('/wiki/:id', authorize('delete', 'Wiki'), async (req: Request, res: Response) => {
  try {
    const existing = await prisma.wikiPage.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
      select: { title: true, projectId: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Wiki页面不存在' } });
      return;
    }

    const deleteRecursive = async (pageId: string) => {
      const children = await prisma.wikiPage.findMany({
        where: { parentId: pageId, deletedAt: null },
        select: { id: true },
      });

      for (const child of children) {
        await deleteRecursive(child.id);
      }

      await prisma.wikiPage.update({
        where: { id: pageId },
        data: { deletedAt: new Date() },
      });
    };

    await deleteRecursive(req.params.id as string);

    res.json({ success: true, data: null });

    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'wiki',
      entityId: req.params.id as string,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    res.status(500).json({ success: false, error: { message: '删除Wiki页面失败' } });
  }
});

export default router;