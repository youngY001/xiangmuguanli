import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { logAudit } from '../services/auditService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// ============ 辅助函数：创建方案版本快照 ============

async function createSchemeVersion(
  schemeId: string,
  title: string,
  content: string | null,
  contentHtml: string | null,
  userId: string,
  changeNote?: string,
): Promise<void> {
  // 获取当前流程图快照
  const flowcharts = await prisma.schemeFlowchart.findMany({
    where: { schemeId },
    select: { name: true, nodesData: true, edgesData: true },
  });
  const flowchartSnap = flowcharts.length > 0 ? JSON.stringify(flowcharts) : null;

  // 智能版本合并：5 分钟内无变更说明的连续保存，合并到最新版本
  const MERGE_WINDOW_MS = 5 * 60 * 1000; // 5 分钟
  const lastVersion = await prisma.schemeVersion.findFirst({
    where: { schemeId },
    orderBy: { version: 'desc' },
    select: { id: true, version: true, createdAt: true, changeNote: true },
  });

  const canMerge = lastVersion
    && !changeNote // 用户未填写变更说明
    && !lastVersion.changeNote // 上一版本也无变更说明（非手动保存）
    && (Date.now() - new Date(lastVersion.createdAt).getTime()) < MERGE_WINDOW_MS;

  if (canMerge) {
    // 合并到最新版本，更新内容
    await prisma.schemeVersion.update({
      where: { id: lastVersion!.id },
      data: { title, content, contentHtml, flowchartSnap },
    });
  } else {
    // 创建新版本
    const nextVersion = (lastVersion?.version ?? 0) + 1;
    await prisma.schemeVersion.create({
      data: {
        schemeId,
        title,
        content,
        contentHtml,
        flowchartSnap,
        version: nextVersion,
        changeNote: changeNote || null,
        createdById: userId,
      },
    });
  }

  // 限制每个方案最多保留 50 个版本
  const excessVersions = await prisma.schemeVersion.findMany({
    where: { schemeId },
    orderBy: { version: 'desc' },
    skip: 50,
    select: { id: true },
  });
  if (excessVersions.length > 0) {
    await prisma.schemeVersion.deleteMany({
      where: { id: { in: excessVersions.map((v) => v.id) } },
    });
  }
}

// ============ 辅助函数：检查审查权限 ============

function canReview(userRole: string): boolean {
  return userRole === 'admin' || userRole === 'project_manager';
}

// ============ 辅助函数：获取关联实体名称 ============

async function getEntityName(entityType: string, entityId: string): Promise<string | null> {
  if (entityType === 'requirement') {
    const req = await prisma.requirement.findFirst({
      where: { id: entityId, deletedAt: null },
      select: { title: true },
    });
    return req?.title ?? null;
  }
  if (entityType === 'defect') {
    const defect = await prisma.defect.findFirst({
      where: { id: entityId },
      select: { title: true },
    });
    return defect?.title ?? null;
  }
  if (entityType === 'task') {
    const task = await prisma.task.findFirst({
      where: { id: entityId, deletedAt: null },
      select: { title: true },
    });
    return task?.title ?? null;
  }
  return null;
}

// =========================================
//  GET /api/projects/:projectId/schemes
//  获取项目的方案列表（支持搜索、状态筛选、分页）
// =========================================

router.get('/projects/:projectId/schemes', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { search, status, priority, category, page = '1', pageSize = '20' } = req.query as Record<string, string>;

    const where: any = {
      projectId,
      deletedAt: null,
    };

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (search && search.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: 'insensitive' } },
        { content: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSizeNum = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const skip = (pageNum - 1) * pageSizeNum;

    const [schemes, total] = await Promise.all([
      prisma.scheme.findMany({
        where,
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          category: true,
          tags: true,
          createdById: true,
          updatedById: true,
          reviewerId: true,
          submittedAt: true,
          reviewedAt: true,
          createdAt: true,
          updatedAt: true,
          createdBy: { select: { id: true, username: true, avatar: true } },
          updatedBy: { select: { id: true, username: true, avatar: true } },
          reviewer: { select: { id: true, username: true, avatar: true } },
          _count: { select: { versions: true, flowcharts: true, associations: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSizeNum,
      }),
      prisma.scheme.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        items: schemes,
        total,
        page: pageNum,
        pageSize: pageSizeNum,
        totalPages: Math.ceil(total / pageSizeNum),
      },
    });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取方案列表失败');
    res.status(500).json({ success: false, error: { message: '获取方案列表失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id
//  获取方案详情（包含关联数据、版本数、流程图）
// =========================================

router.get('/schemes/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        updatedBy: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
        flowcharts: {
          select: { id: true, name: true, description: true, nodesData: true, edgesData: true, createdAt: true, updatedAt: true },
          orderBy: { createdAt: 'asc' },
        },
        associations: {
          include: {
            createdBy: { select: { id: true, username: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    // 获取版本总数和当前版本号
    const versionCount = await prisma.schemeVersion.count({
      where: { schemeId: id },
    });
    const lastVersion = await prisma.schemeVersion.findFirst({
      where: { schemeId: id },
      orderBy: { version: 'desc' },
      select: { version: true },
    });

    res.json({
      success: true,
      data: {
        ...scheme,
        versionCount,
        currentVersion: lastVersion?.version ?? 0,
      },
    });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取方案详情失败');
    res.status(500).json({ success: false, error: { message: '获取方案详情失败' } });
  }
});

// =========================================
//  POST /api/projects/:projectId/schemes
//  创建方案（支持富文本content/contentHtml）
// =========================================

router.post('/projects/:projectId/schemes', async (req: Request, res: Response) => {
  try {
    const projectId = req.params.projectId as string;
    const { title, content, contentHtml, priority, category, tags, changeLog } = req.body;

    if (!title) {
      res.status(400).json({ success: false, error: { message: '方案标题为必填项' } });
      return;
    }

    const scheme = await prisma.scheme.create({
      data: {
        projectId,
        title,
        content: content || null,
        contentHtml: contentHtml || null,
        priority: priority || 'medium',
        category: category || 'general',
        tags: tags || [],
        createdById: req.user!.id,
        updatedById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        updatedBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    // 创建初始版本
    await createSchemeVersion(scheme.id, title, content || null, contentHtml || null, req.user!.id, '初始版本');

    res.status(201).json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'scheme',
      entityId: scheme.id,
      entityName: title,
      projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 创建方案失败');
    res.status(500).json({ success: false, error: { message: '创建方案失败' } });
  }
});

// =========================================
//  PUT /api/schemes/:id
//  更新方案（自动创建版本快照）
// =========================================

router.put('/schemes/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { title, content, contentHtml, priority, category, tags, changeLog } = req.body;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    // 只有 draft 或 revision_needed 状态的方案可以编辑
    if (existing.status !== 'draft' && existing.status !== 'revision_needed') {
      res.status(400).json({ success: false, error: { message: '当前状态的方案不可编辑' } });
      return;
    }

    // 如果内容有变更，先创建版本快照
    const contentChanged = content !== undefined && content !== existing.content;
    const titleChanged = title !== undefined && title !== existing.title;
    const contentHtmlChanged = contentHtml !== undefined && contentHtml !== existing.contentHtml;

    if (contentChanged || titleChanged || contentHtmlChanged) {
      await createSchemeVersion(
        existing.id,
        existing.title,
        existing.content,
        existing.contentHtml,
        req.user!.id,
        changeLog || undefined,
      );
    }

    const scheme = await prisma.scheme.update({
      where: { id },
      data: {
        ...(title !== undefined && { title }),
        ...(content !== undefined && { content }),
        ...(contentHtml !== undefined && { contentHtml }),
        ...(priority !== undefined && { priority }),
        ...(category !== undefined && { category }),
        ...(tags !== undefined && { tags }),
        updatedById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        updatedBy: { select: { id: true, username: true, avatar: true } },
        reviewer: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'scheme',
      entityId: id,
      entityName: scheme.title,
      projectId: scheme.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 更新方案失败');
    res.status(500).json({ success: false, error: { message: '更新方案失败' } });
  }
});

// =========================================
//  DELETE /api/schemes/:id
//  软删除方案
// =========================================

router.delete('/schemes/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, title: true, projectId: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    await prisma.scheme.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    res.json({ success: true, data: null });

    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 删除方案失败');
    res.status(500).json({ success: false, error: { message: '删除方案失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/restore
//  恢复已删除的方案
// =========================================

router.post('/schemes/:id/restore', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: { not: null } },
      select: { id: true, title: true, projectId: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '未找到已删除的方案' } });
      return;
    }

    const scheme = await prisma.scheme.update({
      where: { id: existing.id },
      data: { deletedAt: null, updatedById: req.user!.id },
    });

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'RESTORE',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 恢复方案失败');
    res.status(500).json({ success: false, error: { message: '恢复方案失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/versions
//  获取版本历史列表
// =========================================

router.get('/schemes/:id/versions', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const versions = await prisma.schemeVersion.findMany({
      where: { schemeId: id },
      select: {
        id: true,
        version: true,
        title: true,
        changeNote: true,
        createdById: true,
        createdAt: true,
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { version: 'desc' },
    });

    res.json({ success: true, data: versions });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取版本历史失败');
    res.status(500).json({ success: false, error: { message: '获取版本历史失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/versions/:versionId
//  获取特定版本内容
// =========================================

router.get('/schemes/:id/versions/:versionId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const versionId = req.params.versionId as string;

    const version = await prisma.schemeVersion.findFirst({
      where: {
        id: versionId,
        schemeId: id,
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
    logger.error({ err: error }, '[Scheme] 获取版本内容失败');
    res.status(500).json({ success: false, error: { message: '获取版本内容失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/versions
//  手动创建版本快照
// =========================================

router.post('/schemes/:id/versions', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { changeNote } = req.body;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    await createSchemeVersion(
      existing.id,
      existing.title,
      existing.content,
      existing.contentHtml,
      req.user!.id,
      changeNote,
    );

    // 获取刚创建的版本
    const newVersion = await prisma.schemeVersion.findFirst({
      where: { schemeId: existing.id },
      orderBy: { version: 'desc' },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.status(201).json({ success: true, data: newVersion });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'scheme_version',
      entityId: newVersion!.id,
      entityName: `方案「${existing.title}」版本 #${newVersion!.version}`,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 手动创建版本快照失败');
    res.status(500).json({ success: false, error: { message: '创建版本快照失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/flowcharts
//  获取方案的所有流程图
// =========================================

router.get('/schemes/:id/flowcharts', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const flowcharts = await prisma.schemeFlowchart.findMany({
      where: { schemeId: id },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ success: true, data: flowcharts });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取流程图列表失败');
    res.status(500).json({ success: false, error: { message: '获取流程图列表失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/flowcharts/:flowchartId
//  获取单个流程图详情
// =========================================

router.get('/schemes/:id/flowcharts/:flowchartId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const flowchartId = req.params.flowchartId as string;

    const flowchart = await prisma.schemeFlowchart.findFirst({
      where: {
        id: flowchartId,
        schemeId: id,
      },
    });

    if (!flowchart) {
      res.status(404).json({ success: false, error: { message: '流程图不存在' } });
      return;
    }

    res.json({ success: true, data: flowchart });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取流程图详情失败');
    res.status(500).json({ success: false, error: { message: '获取流程图详情失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/flowcharts
//  创建流程图
// =========================================

router.post('/schemes/:id/flowcharts', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { name, description, nodesData, edgesData } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: { message: '流程图名称为必填项' } });
      return;
    }

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const flowchart = await prisma.schemeFlowchart.create({
      data: {
        schemeId: id,
        name,
        description: description || null,
        nodesData: nodesData || '[]',
        edgesData: edgesData || '[]',
      },
    });

    res.status(201).json({ success: true, data: flowchart });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'scheme_flowchart',
      entityId: flowchart.id,
      entityName: name,
      projectId: scheme.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 创建流程图失败');
    res.status(500).json({ success: false, error: { message: '创建流程图失败' } });
  }
});

// =========================================
//  PUT /api/schemes/:id/flowcharts/:flowchartId
//  更新流程图（保存节点和边数据）
// =========================================

router.put('/schemes/:id/flowcharts/:flowchartId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const flowchartId = req.params.flowchartId as string;
    const { name, description, nodesData, edgesData } = req.body;

    // 检查所属方案状态，已通过的方案不允许编辑
    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { status: true },
    });
    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }
    if (scheme.status === 'approved') {
      res.status(403).json({ success: false, error: { message: '已通过的方案不允许编辑流程图' } });
      return;
    }

    const existing = await prisma.schemeFlowchart.findFirst({
      where: {
        id: flowchartId,
        schemeId: id,
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '流程图不存在' } });
      return;
    }

    const flowchart = await prisma.schemeFlowchart.update({
      where: { id: flowchartId },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(nodesData !== undefined && { nodesData }),
        ...(edgesData !== undefined && { edgesData }),
      },
    });

    res.json({ success: true, data: flowchart });

    // 获取方案信息用于审计日志
    const schemeForAudit = await prisma.scheme.findFirst({
      where: { id },
      select: { projectId: true },
    });

    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'scheme_flowchart',
      entityId: flowchart.id,
      entityName: flowchart.name,
      projectId: schemeForAudit?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 更新流程图失败');
    res.status(500).json({ success: false, error: { message: '更新流程图失败' } });
  }
});

// =========================================
//  DELETE /api/schemes/:id/flowcharts/:flowchartId
//  删除流程图
// =========================================

router.delete('/schemes/:id/flowcharts/:flowchartId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const flowchartId = req.params.flowchartId as string;

    // 检查所属方案状态
    const schemeForStatus = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { status: true },
    });
    if (schemeForStatus?.status === 'approved') {
      res.status(403).json({ success: false, error: { message: '已通过的方案不允许删除流程图' } });
      return;
    }

    const existing = await prisma.schemeFlowchart.findFirst({
      where: {
        id: flowchartId,
        schemeId: id,
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '流程图不存在' } });
      return;
    }

    await prisma.schemeFlowchart.delete({
      where: { id: flowchartId },
    });

    res.json({ success: true, data: null });

    const schemeForAudit = await prisma.scheme.findFirst({
      where: { id },
      select: { projectId: true },
    });

    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'scheme_flowchart',
      entityId: existing.id,
      entityName: existing.name,
      projectId: schemeForAudit?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 删除流程图失败');
    res.status(500).json({ success: false, error: { message: '删除流程图失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/mindmaps
//  获取方案的所有思维导图
// =========================================

router.get('/schemes/:id/mindmaps', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const mindmaps = await prisma.schemeMindMap.findMany({
      where: { schemeId: id },
      orderBy: { createdAt: 'asc' },
    });

    res.json({ success: true, data: mindmaps });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取思维导图列表失败');
    res.status(500).json({ success: false, error: { message: '获取思维导图列表失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/mindmaps/:mindmapId
//  获取单个思维导图详情
// =========================================

router.get('/schemes/:id/mindmaps/:mindmapId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const mindmapId = req.params.mindmapId as string;

    const mindmap = await prisma.schemeMindMap.findFirst({
      where: {
        id: mindmapId,
        schemeId: id,
      },
    });

    if (!mindmap) {
      res.status(404).json({ success: false, error: { message: '思维导图不存在' } });
      return;
    }

    res.json({ success: true, data: mindmap });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取思维导图详情失败');
    res.status(500).json({ success: false, error: { message: '获取思维导图详情失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/mindmaps
//  创建思维导图
// =========================================

router.post('/schemes/:id/mindmaps', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { name, description, content, layout, theme } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: { message: '思维导图名称为必填项' } });
      return;
    }

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const mindmap = await prisma.schemeMindMap.create({
      data: {
        schemeId: id,
        name,
        description: description || null,
        content: content || '# 新建思维导图\n',
        layout: layout || 'tree',
        theme: theme || 'default',
      },
    });

    res.status(201).json({ success: true, data: mindmap });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'scheme_mindmap',
      entityId: mindmap.id,
      entityName: name,
      projectId: scheme.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 创建思维导图失败');
    res.status(500).json({ success: false, error: { message: '创建思维导图失败' } });
  }
});

// =========================================
//  PUT /api/schemes/:id/mindmaps/:mindmapId
//  更新思维导图
// =========================================

router.put('/schemes/:id/mindmaps/:mindmapId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const mindmapId = req.params.mindmapId as string;
    const { name, description, content, layout, theme } = req.body;

    // 检查所属方案状态，已通过的方案不允许编辑
    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { status: true },
    });
    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }
    if (scheme.status === 'approved') {
      res.status(403).json({ success: false, error: { message: '已通过的方案不允许编辑思维导图' } });
      return;
    }

    const existing = await prisma.schemeMindMap.findFirst({
      where: {
        id: mindmapId,
        schemeId: id,
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '思维导图不存在' } });
      return;
    }

    const mindmap = await prisma.schemeMindMap.update({
      where: { id: mindmapId },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(content !== undefined && { content }),
        ...(layout !== undefined && { layout }),
        ...(theme !== undefined && { theme }),
      },
    });

    res.json({ success: true, data: mindmap });

    const schemeForAudit = await prisma.scheme.findFirst({
      where: { id },
      select: { projectId: true },
    });

    logAudit({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'scheme_mindmap',
      entityId: mindmap.id,
      entityName: mindmap.name,
      projectId: schemeForAudit?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 更新思维导图失败');
    res.status(500).json({ success: false, error: { message: '更新思维导图失败' } });
  }
});

// =========================================
//  DELETE /api/schemes/:id/mindmaps/:mindmapId
//  删除思维导图
// =========================================

router.delete('/schemes/:id/mindmaps/:mindmapId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const mindmapId = req.params.mindmapId as string;

    // 检查所属方案状态
    const schemeForStatus = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { status: true },
    });
    if (schemeForStatus?.status === 'approved') {
      res.status(403).json({ success: false, error: { message: '已通过的方案不允许删除思维导图' } });
      return;
    }

    const existing = await prisma.schemeMindMap.findFirst({
      where: {
        id: mindmapId,
        schemeId: id,
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '思维导图不存在' } });
      return;
    }

    await prisma.schemeMindMap.delete({
      where: { id: mindmapId },
    });

    res.json({ success: true, data: null });

    const schemeForAudit = await prisma.scheme.findFirst({
      where: { id },
      select: { projectId: true },
    });

    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'scheme_mindmap',
      entityId: existing.id,
      entityName: existing.name,
      projectId: schemeForAudit?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 删除思维导图失败');
    res.status(500).json({ success: false, error: { message: '删除思维导图失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/associations
//  获取方案的所有关联
// =========================================

router.get('/schemes/:id/associations', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const associations = await prisma.schemeAssociation.findMany({
      where: { schemeId: id },
      include: {
        createdBy: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: associations });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取关联列表失败');
    res.status(500).json({ success: false, error: { message: '获取关联列表失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/associations
//  添加关联（关联需求/缺陷/任务）
// =========================================

router.post('/schemes/:id/associations', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { entityType, entityId, note } = req.body;

    if (!entityType || !entityId) {
      res.status(400).json({ success: false, error: { message: '关联类型和关联实体ID为必填项' } });
      return;
    }

    const validTypes = ['requirement', 'defect', 'task'];
    if (!validTypes.includes(entityType)) {
      res.status(400).json({ success: false, error: { message: '关联类型无效，仅支持 requirement/defect/task' } });
      return;
    }

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    // 获取关联实体名称
    const entityName = await getEntityName(entityType, entityId);
    if (entityName === null) {
      res.status(404).json({ success: false, error: { message: `关联的${entityType === 'requirement' ? '需求' : entityType === 'defect' ? '缺陷' : '任务'}不存在` } });
      return;
    }

    // 检查是否已存在相同关联
    const existingAssoc = await prisma.schemeAssociation.findFirst({
      where: {
        schemeId: id,
        entityType,
        entityId,
      },
    });
    if (existingAssoc) {
      res.status(409).json({ success: false, error: { message: '该关联已存在' } });
      return;
    }

    const association = await prisma.schemeAssociation.create({
      data: {
        schemeId: id,
        entityType,
        entityId,
        entityName,
        note: note || null,
        createdById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true } },
      },
    });

    res.status(201).json({ success: true, data: association });

    logAudit({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'scheme_association',
      entityId: association.id,
      entityName: `${entityType}:${entityName}`,
      projectId: scheme.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 添加关联失败');
    res.status(500).json({ success: false, error: { message: '添加关联失败' } });
  }
});

// =========================================
//  DELETE /api/schemes/:id/associations/:associationId
//  删除关联
// =========================================

router.delete('/schemes/:id/associations/:associationId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const associationId = req.params.associationId as string;

    const existing = await prisma.schemeAssociation.findFirst({
      where: {
        id: associationId,
        schemeId: id,
      },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '关联不存在' } });
      return;
    }

    await prisma.schemeAssociation.delete({
      where: { id: associationId },
    });

    res.json({ success: true, data: null });

    const scheme = await prisma.scheme.findFirst({
      where: { id },
      select: { projectId: true },
    });

    logAudit({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'scheme_association',
      entityId: existing.id,
      entityName: `${existing.entityType}:${existing.entityName}`,
      projectId: scheme?.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 删除关联失败');
    res.status(500).json({ success: false, error: { message: '删除关联失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/submit
//  提交审查（状态从draft变为submitted）
// =========================================

router.post('/schemes/:id/submit', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { reviewerId } = req.body;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    if (existing.status !== 'draft' && existing.status !== 'revision_needed') {
      res.status(400).json({ success: false, error: { message: '只有草稿或需修改状态的方案可以提交审查' } });
      return;
    }

    const updateData: any = {
      status: 'submitted',
      submittedAt: new Date(),
      updatedById: req.user!.id,
    };
    if (reviewerId) {
      updateData.reviewerId = reviewerId;
    }

    const scheme = await prisma.scheme.update({
      where: { id },
      data: updateData,
    });

    // 创建审查记录
    await prisma.schemeReview.create({
      data: {
        schemeId: id,
        action: 'submit',
        reviewerId: req.user!.id,
      },
    });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: existing.id,
        entityName: existing.title,
        projectId: existing.projectId,
        result: 'submitted',
        approverId: req.user!.id,
      },
    }).catch(() => {});

    // 通知项目经理
    const projectManagers = await prisma.projectMember.findMany({
      where: {
        projectId: existing.projectId,
        role: 'project_manager',
      },
      select: { userId: true },
    });

    // 同时通知管理员
    const admins = await prisma.user.findMany({
      where: { role: 'admin', isActive: true },
      select: { id: true },
    });

    const notifyUserIds = new Set([
      ...projectManagers.map((pm) => pm.userId),
      ...admins.map((a) => a.id),
    ]);

    for (const userId of notifyUserIds) {
      await prisma.notification.create({
        data: {
          userId,
          title: '方案提交审查',
          content: `方案「${existing.title}」已提交审查，请及时审核`,
          type: 'info',
          link: `/schemes/${existing.id}`,
        },
      }).catch(() => {});
    }

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'SUBMIT',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 提交审查失败');
    res.status(500).json({ success: false, error: { message: '提交审查失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/approve
//  审查通过（状态变为approved）
// =========================================

router.post('/schemes/:id/approve', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { reviewNote } = req.body;
    const userRole = req.user!.role;

    if (!canReview(userRole)) {
      res.status(403).json({ success: false, error: { message: '只有项目经理或管理员可以审查方案' } });
      return;
    }

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    if (existing.status !== 'submitted' && existing.status !== 'reviewing') {
      res.status(400).json({ success: false, error: { message: '只有已提交或审查中的方案可以审批通过' } });
      return;
    }

    const scheme = await prisma.scheme.update({
      where: { id },
      data: {
        status: 'approved',
        reviewerId: req.user!.id,
        reviewNote: reviewNote || null,
        reviewedAt: new Date(),
        updatedById: req.user!.id,
      },
    });

    // 创建审查记录
    await prisma.schemeReview.create({
      data: {
        schemeId: id,
        action: 'approve',
        reviewNote: reviewNote || null,
        reviewerId: req.user!.id,
      },
    });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: existing.id,
        entityName: existing.title,
        projectId: existing.projectId,
        result: 'approved',
        reviewNote: reviewNote || null,
        approverId: req.user!.id,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: existing.createdById,
        title: '方案审查通过',
        content: `方案「${existing.title}」已审查通过`,
        type: 'success',
        link: `/schemes/${existing.id}`,
      },
    });

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'APPROVE',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 审查通过失败');
    res.status(500).json({ success: false, error: { message: '审查通过操作失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/reject
//  审查驳回（状态变为revision_needed）
// =========================================

router.post('/schemes/:id/reject', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { reviewNote } = req.body;
    const userRole = req.user!.role;

    if (!canReview(userRole)) {
      res.status(403).json({ success: false, error: { message: '只有项目经理或管理员可以审查方案' } });
      return;
    }

    if (!reviewNote) {
      res.status(400).json({ success: false, error: { message: '驳回时必须提供审核意见' } });
      return;
    }

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    if (existing.status !== 'submitted' && existing.status !== 'reviewing') {
      res.status(400).json({ success: false, error: { message: '只有已提交或审查中的方案可以驳回' } });
      return;
    }

    const scheme = await prisma.scheme.update({
      where: { id },
      data: {
        status: 'revision_needed',
        reviewerId: req.user!.id,
        reviewNote,
        reviewedAt: new Date(),
        updatedById: req.user!.id,
      },
    });

    // 创建审查记录
    await prisma.schemeReview.create({
      data: {
        schemeId: id,
        action: 'reject',
        reviewNote,
        reviewerId: req.user!.id,
      },
    });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: existing.id,
        entityName: existing.title,
        projectId: existing.projectId,
        result: 'rejected',
        reviewNote,
        approverId: req.user!.id,
      },
    }).catch(() => {});

    // 通知创建者
    await prisma.notification.create({
      data: {
        userId: existing.createdById,
        title: '方案被驳回',
        content: `方案「${existing.title}」已被驳回，原因：${reviewNote}`,
        type: 'warning',
        link: `/schemes/${existing.id}`,
      },
    });

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'REJECT',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 审查驳回失败');
    res.status(500).json({ success: false, error: { message: '审查驳回操作失败' } });
  }
});

// =========================================
//  POST /api/schemes/:id/withdraw
//  撤回提交（状态回到draft）
// =========================================

router.post('/schemes/:id/withdraw', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const existing = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    if (existing.status !== 'submitted' && existing.status !== 'reviewing') {
      res.status(400).json({ success: false, error: { message: '只有已提交或审查中的方案可以撤回' } });
      return;
    }

    // 只有方案创建者可以撤回
    if (existing.createdById !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '只有方案创建者可以撤回提交' } });
      return;
    }

    const scheme = await prisma.scheme.update({
      where: { id },
      data: {
        status: 'draft',
        submittedAt: null,
        updatedById: req.user!.id,
      },
    });

    // 创建审查记录
    await prisma.schemeReview.create({
      data: {
        schemeId: id,
        action: 'withdraw',
        reviewerId: req.user!.id,
      },
    });

    // 创建审批记录
    prisma.approvalRecord.create({
      data: {
        entityType: 'scheme',
        entityId: existing.id,
        entityName: existing.title,
        projectId: existing.projectId,
        result: 'withdrawn',
        approverId: req.user!.id,
      },
    }).catch(() => {});

    res.json({ success: true, data: scheme });

    logAudit({
      userId: req.user!.id,
      action: 'WITHDRAW',
      entityType: 'scheme',
      entityId: existing.id,
      entityName: existing.title,
      projectId: existing.projectId,
      req,
    }).catch(() => {});
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 撤回提交失败');
    res.status(500).json({ success: false, error: { message: '撤回提交失败' } });
  }
});

// =========================================
//  GET /api/schemes/:id/reviews
//  获取审查记录列表
// =========================================

router.get('/schemes/:id/reviews', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const scheme = await prisma.scheme.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!scheme) {
      res.status(404).json({ success: false, error: { message: '方案不存在' } });
      return;
    }

    const reviews = await prisma.schemeReview.findMany({
      where: { schemeId: id },
      include: {
        reviewer: { select: { id: true, username: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: reviews });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取审查记录失败');
    res.status(500).json({ success: false, error: { message: '获取审查记录失败' } });
  }
});

// ============ AI 生成流程图 ============

router.post('/ai-generate', async (req: Request, res: Response) => {
  try {
    const { description } = req.body;
    if (!description || typeof description !== 'string') {
      return res.status(400).json({ success: false, error: { message: '请提供流程描述' } });
    }

    // 基于规则的简单解析（无需外部 LLM）
    const steps = description
      .split(/[→\-—>]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0);

    if (steps.length === 0) {
      return res.status(400).json({ success: false, error: { message: '无法解析流程描述' } });
    }

    const nodes: any[] = [];
    const edges: any[] = [];

    // 添加开始节点
    nodes.push({
      id: 'ai-start',
      data: { label: '开始', nodeType: 'startEnd', color: '#22c55e' },
      position: { x: 300, y: 0 },
      type: 'startEnd',
    });

    // 添加步骤节点
    steps.forEach((step, idx) => {
      const isDecision = step.includes('?') || step.includes('？') || step.includes('判断') || step.includes('是否');
      const nodeId = `ai-step-${idx}`;
      nodes.push({
        id: nodeId,
        data: {
          label: step,
          nodeType: isDecision ? 'decision' : 'process',
          color: isDecision ? '#f97316' : '#0891b2',
        },
        position: { x: 300, y: 100 + (idx + 1) * 120 },
        type: isDecision ? 'decision' : 'process',
      });

      // 连接边
      const sourceId = idx === 0 ? 'ai-start' : `ai-step-${idx - 1}`;
      edges.push({
        id: `ai-edge-${idx}`,
        source: sourceId,
        target: nodeId,
        type: 'default',
      });
    });

    // 添加结束节点
    const lastStepId = `ai-step-${steps.length - 1}`;
    nodes.push({
      id: 'ai-end',
      data: { label: '结束', nodeType: 'startEnd', color: '#ef4444' },
      position: { x: 300, y: 100 + (steps.length + 1) * 120 },
      type: 'startEnd',
    });
    edges.push({
      id: `ai-edge-${steps.length}`,
      source: lastStepId,
      target: 'ai-end',
      type: 'default',
    });

    // 检测条件分支（如果步骤中有"是/否"关键词，添加分支）
    steps.forEach((step, idx) => {
      if (step.includes('?') || step.includes('？') || step.includes('判断') || step.includes('是否')) {
        // 添加"否"分支到结束
        edges.push({
          id: `ai-edge-no-${idx}`,
          source: `ai-step-${idx}`,
          target: 'ai-end',
          type: 'default',
          label: '否',
        });
        // 修改原边标签为"是"
        const originalEdge = edges.find(e => e.source === `ai-step-${idx}` && e.target === `ai-step-${idx + 1}`);
        if (originalEdge) originalEdge.label = '是';
      }
    });

    res.json({ success: true, data: { nodes, edges } });
  } catch (error: any) {
    logger.error('AI 生成流程图失败:', error);
    res.status(500).json({ success: false, error: { message: 'AI 生成失败' } });
  }
});

// =========================================
//  方案评论/批注
// =========================================

// 获取方案评论列表
router.get('/schemes/:id/comments', async (req: Request, res: Response) => {
  try {
    const schemeId = req.params.id as string;
    const comments = await prisma.schemeComment.findMany({
      where: { schemeId, parentId: null },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
        replies: {
          include: { createdBy: { select: { id: true, username: true, avatar: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: comments });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取评论失败');
    res.status(500).json({ success: false, error: { message: '获取评论失败' } });
  }
});

// 添加评论
router.post('/schemes/:id/comments', async (req: Request, res: Response) => {
  try {
    const schemeId = req.params.id as string;
    const { content, parentId, targetType, targetId, quoteText } = req.body;

    if (!content?.trim()) {
      res.status(400).json({ success: false, error: { message: '评论内容不能为空' } });
      return;
    }

    const comment = await prisma.schemeComment.create({
      data: {
        schemeId,
        content: content.trim(),
        parentId: parentId || null,
        targetType: targetType || null,
        targetId: targetId || null,
        quoteText: quoteText || null,
        createdById: req.user!.id,
      },
      include: {
        createdBy: { select: { id: true, username: true, avatar: true } },
      },
    });

    res.json({ success: true, data: comment });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 添加评论失败');
    res.status(500).json({ success: false, error: { message: '添加评论失败' } });
  }
});

// 解决/取消解决评论
router.put('/schemes/:id/comments/:commentId/resolve', async (req: Request, res: Response) => {
  try {
    const commentId = req.params.commentId as string;
    const { resolved } = req.body;

    const comment = await prisma.schemeComment.update({
      where: { id: commentId },
      data: { resolved: resolved ?? true },
    });

    res.json({ success: true, data: comment });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 更新评论状态失败');
    res.status(500).json({ success: false, error: { message: '更新评论状态失败' } });
  }
});

// 删除评论
router.delete('/schemes/:id/comments/:commentId', async (req: Request, res: Response) => {
  try {
    const commentId = req.params.commentId as string;
    await prisma.schemeComment.delete({ where: { id: commentId } });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 删除评论失败');
    res.status(500).json({ success: false, error: { message: '删除评论失败' } });
  }
});

// =========================================
//  方案成本估算
// =========================================

// 获取成本估算列表
router.get('/schemes/:id/costs', async (req: Request, res: Response) => {
  try {
    const schemeId = req.params.id as string;
    const costs = await prisma.schemeCostEstimate.findMany({
      where: { schemeId },
      include: { createdBy: { select: { id: true, username: true } } },
      orderBy: { sortOrder: 'asc' },
    });
    res.json({ success: true, data: costs });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 获取成本估算失败');
    res.status(500).json({ success: false, error: { message: '获取成本估算失败' } });
  }
});

// 添加/更新成本项
router.post('/schemes/:id/costs', async (req: Request, res: Response) => {
  try {
    const schemeId = req.params.id as string;
    const { items } = req.body; // items: Array<{ id?, type, role, description, unit, quantity, unitCost }>

    if (!Array.isArray(items)) {
      res.status(400).json({ success: false, error: { message: '参数格式错误' } });
      return;
    }

    // 删除旧数据，批量插入新数据
    await prisma.schemeCostEstimate.deleteMany({ where: { schemeId } });

    const created = await prisma.schemeCostEstimate.createMany({
      data: items.map((item: any, index: number) => ({
        schemeId,
        type: item.type || 'labor',
        role: item.role || null,
        description: item.description || null,
        unit: item.unit || '人天',
        quantity: Number(item.quantity) || 0,
        unitCost: Number(item.unitCost) || 0,
        totalCost: (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
        sortOrder: index,
        createdById: req.user!.id,
      })),
    });

    const costs = await prisma.schemeCostEstimate.findMany({
      where: { schemeId },
      orderBy: { sortOrder: 'asc' },
    });

    res.json({ success: true, data: costs });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 保存成本估算失败');
    res.status(500).json({ success: false, error: { message: '保存成本估算失败' } });
  }
});

// =========================================
//  方案复制
// =========================================

router.post('/schemes/:id/copy', async (req: Request, res: Response) => {
  try {
    const sourceId = req.params.id as string;
    const { title } = req.body;

    const source = await prisma.scheme.findFirst({
      where: { id: sourceId, deletedAt: null },
      include: {
        flowcharts: true,
        mindmaps: true,
        associations: true,
        costEstimates: true,
      },
    });

    if (!source) {
      res.status(404).json({ success: false, error: { message: '源方案不存在' } });
      return;
    }

    const newScheme = await prisma.$transaction(async (tx) => {
      // 创建新方案
      const scheme = await tx.scheme.create({
        data: {
          projectId: source.projectId,
          title: title || `${source.title} (副本)`,
          content: source.content,
          contentHtml: source.contentHtml,
          priority: source.priority,
          category: source.category,
          tags: source.tags,
          status: 'draft',
          createdById: req.user!.id,
        },
      });

      // 复制流程图
      for (const fc of source.flowcharts) {
        await tx.schemeFlowchart.create({
          data: {
            schemeId: scheme.id,
            name: fc.name,
            description: fc.description,
            nodesData: fc.nodesData,
            edgesData: fc.edgesData,
          },
        });
      }

      // 复制思维导图
      for (const mm of source.mindmaps) {
        await tx.schemeMindMap.create({
          data: {
            schemeId: scheme.id,
            name: mm.name,
            description: mm.description,
            content: mm.content,
            layout: mm.layout,
            theme: mm.theme,
          },
        });
      }

      // 复制关联
      for (const assoc of source.associations) {
        await tx.schemeAssociation.create({
          data: {
            schemeId: scheme.id,
            entityType: assoc.entityType,
            entityId: assoc.entityId,
            entityName: assoc.entityName,
            note: assoc.note,
            createdById: req.user!.id,
          },
        });
      }

      // 复制成本估算
      if (source.costEstimates.length > 0) {
        await tx.schemeCostEstimate.createMany({
          data: source.costEstimates.map((ce) => ({
            schemeId: scheme.id,
            type: ce.type,
            role: ce.role,
            description: ce.description,
            unit: ce.unit,
            quantity: ce.quantity,
            unitCost: ce.unitCost,
            totalCost: ce.totalCost,
            sortOrder: ce.sortOrder,
            createdById: req.user!.id,
          })),
        });
      }

      return scheme;
    });

    res.json({ success: true, data: newScheme });
  } catch (error) {
    logger.error({ err: error }, '[Scheme] 复制方案失败');
    res.status(500).json({ success: false, error: { message: '复制方案失败' } });
  }
});

export default router;
