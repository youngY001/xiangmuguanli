import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { uploadFile, getFileUrl, getFilePreviewUrl, deleteFile, isMinioAvailable } from '../services/minioService';
import {
  uploadToLocal,
  getLocalFileUrl,
  getLocalFilePreviewUrl,
  deleteLocalFile,
  getLocalFilePath,
  isLocalObjectKey,
  isLocalStorageAvailable,
} from '../services/localStorageService';
import logger from '../config/logger';

const router = Router();

const VALID_CATEGORIES = ['contract', 'signature', 'technical', 'report', 'meeting', 'finance', 'other'] as const;
const VALID_ACCESS_LEVELS = ['public', 'project', 'private'] as const;

function isValidCategory(val: string): val is typeof VALID_CATEGORIES[number] {
  return (VALID_CATEGORIES as readonly string[]).includes(val);
}

function isValidAccessLevel(val: string): val is typeof VALID_ACCESS_LEVELS[number] {
  return (VALID_ACCESS_LEVELS as readonly string[]).includes(val);
}

async function checkFileAccess(record: { accessLevel: string; userId: string; projectId: string }, req: Request): Promise<boolean> {
  if (record.accessLevel === 'public') return true;
  if (record.userId === req.user!.id) return true;
  if (record.accessLevel === 'project') {
    const member = await prisma.projectMember.findFirst({
      where: { projectId: record.projectId, userId: req.user!.id },
    });
    return !!member;
  }
  return false;
}

router.use(authenticate);

router.get('/local-files/:projectId/:fileName', async (req: Request, res: Response) => {
  try {
    const { projectId, fileName } = req.params;
    const objectKey = `local://${projectId}/${fileName}`;
    const filePath = getLocalFilePath(objectKey);

    const exists = await fs.promises.access(filePath, fs.constants.F_OK).then(() => true).catch(() => false);
    if (!exists) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    const record = await prisma.fileRecord.findFirst({
      where: { objectKey, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件记录不存在' } });
      return;
    }

    // 认证后校验文件访问权限
    if (!(await checkFileAccess(record, req))) {
      res.status(403).json({ success: false, error: { message: '您没有权限访问此文件' } });
      return;
    }

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', record.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(record.originalName)}"`);
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (error: any) {
    logger.error({ err: error }, '[Files] 本地文件读取失败:');
    res.status(500).json({ success: false, error: { message: '文件读取失败' } });
  }
});

const ALLOWED_EXTENSIONS = [
  '.jpg', '.jpeg', '.png', '.gif', '.svg', '.webp',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.md', '.csv',
  '.zip', '.rar', '.7z',
  '.json', '.xml',
];

const ALLOWED_MIME_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/svg+xml', 'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/markdown', 'text/csv',
  'application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed',
  'application/json', 'text/xml', 'application/xml',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = file.mimetype;
    if (ALLOWED_EXTENSIONS.includes(ext) || ALLOWED_MIME_TYPES.includes(mime)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${ext || mime}`));
    }
  },
});

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {return `${bytes} B`;}
  if (bytes < 1024 * 1024) {return `${(bytes / 1024).toFixed(1)} KB`;}
  if (bytes < 1024 * 1024 * 1024) {return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;}
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

router.post(
  '/projects/:projectId/files',
  upload.array('files', 10),
  async (req: Request, res: Response) => {
    try {
      if (!isMinioAvailable() && !isLocalStorageAvailable()) {
        res.status(503).json({
          success: false,
          error: { message: '文件存储服务暂不可用，请联系管理员' },
        });
        return;
      }

      const { projectId } = req.params;
      const files = req.files as Express.Multer.File[];

      if (!files || files.length === 0) {
        res.status(400).json({ success: false, error: { message: '请选择要上传的文件' } });
        return;
      }

      const category = (req.body.category as string) || 'other';
      const description = (req.body.description as string) || null;
      const accessLevel = (req.body.accessLevel as string) || 'project';
      const tagsStr = req.body.tags as string | undefined;
      const tags = tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(Boolean) : [];

      if (!isValidCategory(category)) {
        res.status(400).json({ success: false, error: { message: `无效的文件分类: ${category}` } });
        return;
      }
      if (!isValidAccessLevel(accessLevel)) {
        res.status(400).json({ success: false, error: { message: `无效的访问级别: ${accessLevel}` } });
        return;
      }

      const results: any[] = [];
      for (const file of files) {
        const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._\-\u4e00-\u9fff]/g, '_');

        let objectKey: string;
        let fileName: string;

        if (isMinioAvailable()) {
          const result = await uploadFile(projectId as string, file.buffer, safeName, file.mimetype);
          objectKey = result.objectKey;
          fileName = result.fileName;
        } else {
          const result = await uploadToLocal(projectId as string, file.buffer, safeName, file.mimetype);
          objectKey = result.objectKey;
          fileName = result.fileName;
        }

        const record = await prisma.fileRecord.create({
          data: {
            projectId: projectId as string,
            userId: req.user!.id,
            fileName,
            originalName: safeName,
            mimeType: file.mimetype,
            size: file.size,
            objectKey,
            category,
            description,
            accessLevel,
            tags,
            version: 1,
          },
          include: {
            user: { select: { id: true, username: true, avatar: true } },
          },
        });

        results.push(record);
      }

      res.status(201).json({ success: true, data: results });
    } catch (error: any) {
      logger.error({ err: error }, '[Files] 上传失败:');
      res.status(500).json({ success: false, error: { message: '文件上传失败' } });
    }
  },
);

router.get('/projects/:projectId/files', async (req: Request, res: Response) => {
  try {
    const { projectId } = req.params;
    const {
      taskId,
      category,
      accessLevel,
      search,
      startDate,
      endDate,
      uploaderId,
      page = '1',
      pageSize = '20',
    } = req.query as Record<string, string>;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);
    const skip = (pageNum - 1) * size;

    const where: any = { projectId: projectId as string, deletedAt: null, parentFileId: null };
    if (taskId) where.taskId = taskId as string;
    if (category) where.category = category;
    if (accessLevel) where.accessLevel = accessLevel;
    if (uploaderId) where.userId = uploaderId;
    if (search) {
      where.OR = [
        { originalName: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [records, total] = await Promise.all([
      prisma.fileRecord.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, username: true, avatar: true } },
          task: { select: { id: true, title: true } },
          _count: { select: { childFiles: { where: { deletedAt: null } } } },
        },
      }),
      prisma.fileRecord.count({ where }),
    ]);

    const data = records.map((r) => ({
      ...r,
      sizeFormatted: formatFileSize(r.size),
      versionCount: r._count.childFiles + 1,
      childFiles: undefined,
      _count: undefined,
    }));

    res.json({
      success: true,
      data,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    logger.error({ err: error }, '[Files] 获取列表失败:');
    res.status(500).json({ success: false, error: { message: '获取文件列表失败' } });
  }
});

router.get('/files/categories', async (_req: Request, res: Response) => {
  const categories = [
    { value: 'contract', label: '合同文件', icon: 'FileWordOutlined', color: '#3b82f6' },
    { value: 'signature', label: '签字文件', icon: 'FilePdfOutlined', color: '#ef4444' },
    { value: 'technical', label: '技术文档', icon: 'FileTextOutlined', color: '#8b5cf6' },
    { value: 'report', label: '报告文件', icon: 'FileExcelOutlined', color: '#22c55e' },
    { value: 'meeting', label: '会议纪要', icon: 'FilePptOutlined', color: '#f59e0b' },
    { value: 'finance', label: '财务文件', icon: 'FileExcelOutlined', color: '#14b8a6' },
    { value: 'other', label: '其他文件', icon: 'FileOutlined', color: '#64748b' },
  ];
  res.json({ success: true, data: categories });
});

router.get('/files/:id/download', async (req: Request, res: Response) => {
  try {
    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    if (!(await checkFileAccess(record, req))) {
      res.status(403).json({ success: false, error: { message: '您没有权限访问此文件' } });
      return;
    }

    if (isLocalObjectKey(record.objectKey)) {
      const filePath = getLocalFilePath(record.objectKey);
      const exists = await fs.promises.access(filePath, fs.constants.F_OK).then(() => true).catch(() => false);
      if (!exists) {
        res.status(404).json({ success: false, error: { message: '文件不存在' } });
        return;
      }
      res.setHeader('Content-Type', record.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(record.originalName)}"`);
      const stream = fs.createReadStream(filePath);
      stream.pipe(res);
      return;
    }

    if (!isMinioAvailable()) {
      res.status(503).json({
        success: false,
        error: { message: '文件存储服务暂不可用' },
      });
      return;
    }

    const url = await getFileUrl(record.objectKey);
    res.redirect(url);
  } catch (error: any) {
    logger.error({ err: error }, '[Files] 下载失败:');
    res.status(500).json({ success: false, error: { message: '文件下载失败' } });
  }
});

router.get('/files/:id/url', async (req: Request, res: Response) => {
  try {
    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    if (!(await checkFileAccess(record, req))) {
      res.status(403).json({ success: false, error: { message: '您没有权限访问此文件' } });
      return;
    }

    if (isLocalObjectKey(record.objectKey)) {
      const url = await getLocalFileUrl(record.objectKey);
      res.json({ success: true, data: { url } });
      return;
    }

    if (!isMinioAvailable()) {
      res.status(503).json({
        success: false,
        error: { message: '文件存储服务暂不可用' },
      });
      return;
    }

    const url = await getFileUrl(record.objectKey);
    res.json({ success: true, data: { url } });
  } catch (error: any) {
    logger.error({ err: error }, '[Files] 获取URL失败:');
    res.status(500).json({ success: false, error: { message: '获取文件链接失败' } });
  }
});

router.get('/files/:id/preview', async (req: Request, res: Response) => {
  try {
    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    if (!(await checkFileAccess(record, req))) {
      res.status(403).json({ success: false, error: { message: '您没有权限访问此文件' } });
      return;
    }

    if (isLocalObjectKey(record.objectKey)) {
      const url = await getLocalFilePreviewUrl(record.objectKey);
      res.json({ success: true, data: { url, mimeType: record.mimeType, originalName: record.originalName, size: record.size } });
      return;
    }

    if (!isMinioAvailable()) {
      res.status(503).json({
        success: false,
        error: { message: '文件存储服务暂不可用' },
      });
      return;
    }

    const url = await getFilePreviewUrl(record.objectKey, record.mimeType);
    res.json({ success: true, data: { url, mimeType: record.mimeType, originalName: record.originalName, size: record.size } });
  } catch (error: any) {
    logger.error({ err: error }, '[Files] 获取预览URL失败:');
    res.status(500).json({ success: false, error: { message: '获取预览链接失败' } });
  }
});

router.get('/files/:id/versions', async (req: Request, res: Response) => {
  try {
    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    const rootFileId = record.parentFileId || record.id;

    const versions = await prisma.fileRecord.findMany({
      where: {
        OR: [
          { id: rootFileId, deletedAt: null },
          { parentFileId: rootFileId, deletedAt: null },
        ],
      },
      orderBy: { version: 'asc' },
      include: {
        user: { select: { id: true, username: true, avatar: true } },
      },
    });

    const data = versions.map((v) => ({
      ...v,
      sizeFormatted: formatFileSize(v.size),
    }));

    res.json({ success: true, data });
  } catch (error) {
    logger.error({ err: error }, '[Files] 获取版本历史失败:');
    res.status(500).json({ success: false, error: { message: '获取版本历史失败' } });
  }
});

router.post(
  '/files/:id/versions',
  upload.array('files', 1),
  async (req: Request, res: Response) => {
    try {
      if (!isMinioAvailable() && !isLocalStorageAvailable()) {
        res.status(503).json({
          success: false,
          error: { message: '文件存储服务暂不可用' },
        });
        return;
      }

      const { id } = req.params;
      const fileId = id as string;
      const files = req.files as Express.Multer.File[];

      if (!files || files.length === 0) {
        res.status(400).json({ success: false, error: { message: '请选择要上传的文件' } });
        return;
      }

      const currentRecord = await prisma.fileRecord.findFirst({
        where: { id: fileId, deletedAt: null },
      });

      if (!currentRecord) {
        res.status(404).json({ success: false, error: { message: '原文件不存在' } });
        return;
      }

      if (currentRecord.userId !== req.user!.id) {
        res.status(403).json({ success: false, error: { message: '只有文件上传者可以上传新版本' } });
        return;
      }

      const rootFileId = currentRecord.parentFileId || currentRecord.id;

      const latestVersion = await prisma.fileRecord.findFirst({
        where: {
          OR: [
            { id: rootFileId, deletedAt: null },
            { parentFileId: rootFileId, deletedAt: null },
          ],
        },
        orderBy: { version: 'desc' },
        select: { version: true },
      });

      const nextVersion = (latestVersion?.version || 1) + 1;
      const file = files[0];
      const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._\-\u4e00-\u9fff]/g, '_');

      let objectKey: string;
      let fileName: string;

      if (isMinioAvailable()) {
        const result = await uploadFile(currentRecord.projectId, file.buffer, safeName, file.mimetype);
        objectKey = result.objectKey;
        fileName = result.fileName;
      } else {
        const result = await uploadToLocal(currentRecord.projectId, file.buffer, safeName, file.mimetype);
        objectKey = result.objectKey;
        fileName = result.fileName;
      }

      const description = (req.body.description as string) || null;

      const newRecord = await prisma.fileRecord.create({
        data: {
          projectId: currentRecord.projectId,
          taskId: currentRecord.taskId,
          userId: req.user!.id,
          fileName,
          originalName: safeName,
          mimeType: file.mimetype,
          size: file.size,
          objectKey,
          category: currentRecord.category,
          description: description || currentRecord.description,
          accessLevel: currentRecord.accessLevel,
          tags: currentRecord.tags,
          version: nextVersion,
          parentFileId: rootFileId,
        },
        include: {
          user: { select: { id: true, username: true, avatar: true } },
        },
      });

      res.status(201).json({ success: true, data: { ...newRecord, sizeFormatted: formatFileSize(newRecord.size) } });
    } catch (error: any) {
      logger.error({ err: error }, '[Files] 上传新版本失败:');
      res.status(500).json({ success: false, error: { message: '上传新版本失败' } });
    }
  },
);

router.delete('/files/:id', async (req: Request, res: Response) => {
  try {
    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    if (record.userId !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '只有文件上传者或管理员可以删除文件' } });
      return;
    }

    await prisma.fileRecord.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });

    try {
      if (isLocalObjectKey(record.objectKey)) {
        await deleteLocalFile(record.objectKey);
      } else if (isMinioAvailable()) {
        await deleteFile(record.objectKey);
      }
    } catch (err) {
      logger.warn({ err, objectKey: record.objectKey }, '[Files] 文件删除失败');
    }

    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, '[Files] 删除失败:');
    res.status(500).json({ success: false, error: { message: '文件删除失败' } });
  }
});

router.delete('/files/batch-delete', async (req: Request, res: Response) => {
  try {
    const { ids } = req.body as { ids: string[] };
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ success: false, error: { message: '请选择要删除的文件' } });
      return;
    }

    const records = await prisma.fileRecord.findMany({
      where: { id: { in: ids }, deletedAt: null },
    });

    const allowedIds = records
      .filter(r => r.userId === req.user!.id || req.user!.role === 'admin')
      .map(r => r.id);

    if (allowedIds.length === 0) {
      res.status(403).json({ success: false, error: { message: '您没有权限删除选中的文件' } });
      return;
    }

    await prisma.fileRecord.updateMany({
      where: { id: { in: allowedIds } },
      data: { deletedAt: new Date() },
    });

    for (const record of records.filter(r => allowedIds.includes(r.id))) {
      try {
        if (isLocalObjectKey(record.objectKey)) {
          await deleteLocalFile(record.objectKey);
        } else if (isMinioAvailable()) {
          await deleteFile(record.objectKey);
        }
      } catch (err) {
        logger.warn({ err, objectKey: record.objectKey }, '[Files] 批量删除-文件删除失败');
      }
    }

    res.json({ success: true, data: { deletedCount: allowedIds.length } });
  } catch (error) {
    logger.error({ err: error }, '[Files] 批量删除失败:');
    res.status(500).json({ success: false, error: { message: '批量删除失败' } });
  }
});

router.put('/files/:id', async (req: Request, res: Response) => {
  try {
    const { taskId, category, description, accessLevel, tags } = req.body;

    const record = await prisma.fileRecord.findFirst({
      where: { id: req.params.id as string, deletedAt: null },
    });

    if (!record) {
      res.status(404).json({ success: false, error: { message: '文件不存在' } });
      return;
    }

    if (record.userId !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ success: false, error: { message: '只有文件上传者或管理员可以修改文件信息' } });
      return;
    }

    const updateData: any = {};
    if (taskId !== undefined) updateData.taskId = taskId || null;
    if (category !== undefined) {
      if (!isValidCategory(category)) {
        res.status(400).json({ success: false, error: { message: `无效的文件分类: ${category}` } });
        return;
      }
      updateData.category = category;
    }
    if (description !== undefined) updateData.description = description || null;
    if (accessLevel !== undefined) {
      if (!isValidAccessLevel(accessLevel)) {
        res.status(400).json({ success: false, error: { message: `无效的访问级别: ${accessLevel}` } });
        return;
      }
      updateData.accessLevel = accessLevel;
    }
    if (tags !== undefined) {
      updateData.tags = Array.isArray(tags) ? tags : [];
    }

    const updated = await prisma.fileRecord.update({
      where: { id: req.params.id as string },
      data: updateData,
      include: {
        user: { select: { id: true, username: true, avatar: true } },
        task: { select: { id: true, title: true } },
      },
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, '[Files] 更新失败:');
    res.status(500).json({ success: false, error: { message: '文件更新失败' } });
  }
});

export default router;
