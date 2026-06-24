import { Router, Request, Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'text/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];
    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(csv|xlsx|xls)$/i)) {
      cb(null, true);
    } else {
      cb(new Error('仅支持 CSV / Excel 格式'));
    }
  },
});

// POST /api/import/preview - 解析文件并返回预览数据
router.post('/import/preview', upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: { message: '请上传文件' } });
      return;
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '' });

    if (jsonData.length === 0) {
      res.status(400).json({ success: false, error: { message: '文件为空' } });
      return;
    }

    // 第一行作为表头
    const headers = jsonData[0] as string[];
    const rows = jsonData.slice(1).filter((row) => (row as string[]).some((cell) => String(cell).trim()));

    res.json({
      success: true,
      data: {
        headers,
        rows: rows.slice(0, 100),
        totalRows: rows.length,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '文件解析失败，请检查文件格式' } });
  }
});

// POST /api/import/tasks - 批量创建任务
router.post('/import/tasks', async (req: Request, res: Response) => {
  try {
    const { projectId, data, columnMap } = req.body as {
      projectId: string;
      data: Record<string, string>[];
      columnMap: Record<string, string>;
    };

    if (!projectId || !data || data.length === 0) {
      res.status(400).json({ success: false, error: { message: '缺少必要参数' } });
      return;
    }

    const created: any[] = [];
    const errors: string[] = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const title = row[columnMap.title] || '';
      if (!title.trim()) {
        errors.push(`第 ${i + 1} 行: 标题为空`);
        continue;
      }

      try {
        const taskData: Record<string, unknown> = {
          projectId,
          title: title.trim(),
          description: columnMap.description ? (row[columnMap.description] || '') : '',
          status: columnMap.status ? (row[columnMap.status] || 'todo') : 'todo',
          priority: columnMap.priority ? (row[columnMap.priority] || 'medium') : 'medium',
        };

        if (columnMap.startDate && row[columnMap.startDate]) {
          taskData.startDate = new Date(row[columnMap.startDate]);
        }
        if (columnMap.endDate && row[columnMap.endDate]) {
          taskData.endDate = new Date(row[columnMap.endDate]);
        }
        if (columnMap.estimatedHours && row[columnMap.estimatedHours]) {
          taskData.estimatedHours = parseFloat(row[columnMap.estimatedHours]) || undefined;
        }

        const task = await prisma.task.create({
          data: taskData as any,
        });
        created.push(task);
      } catch (err) {
        errors.push(`第 ${i + 1} 行: 创建失败 (${(err as Error).message})`);
      }
    }

    res.json({
      success: true,
      data: {
        created: created.length,
        errors,
        total: data.length,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '批量创建失败' } });
  }
});

// POST /api/import/requirements - 批量创建需求
router.post('/import/requirements', async (req: Request, res: Response) => {
  try {
    const { projectId, data, columnMap } = req.body as {
      projectId: string;
      data: Record<string, string>[];
      columnMap: Record<string, string>;
    };

    if (!projectId || !data || data.length === 0) {
      res.status(400).json({ success: false, error: { message: '缺少必要参数' } });
      return;
    }

    const created: any[] = [];
    const errors: string[] = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const title = row[columnMap.title] || '';
      if (!title.trim()) {
        errors.push(`第 ${i + 1} 行: 标题为空`);
        continue;
      }

      try {
        const reqData: Record<string, unknown> = {
          projectId,
          title: title.trim(),
          description: columnMap.description ? (row[columnMap.description] || '') : '',
          priority: columnMap.priority ? (row[columnMap.priority] || 'medium') : 'medium',
        };

        const requirement = await prisma.requirement.create({
          data: reqData as any,
        });
        created.push(requirement);
      } catch (err) {
        errors.push(`第 ${i + 1} 行: 创建失败 (${(err as Error).message})`);
      }
    }

    res.json({
      success: true,
      data: {
        created: created.length,
        errors,
        total: data.length,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: { message: '批量创建失败' } });
  }
});

// POST /api/import/zentao/connect - 连接禅道并获取可迁移数据
router.post('/import/zentao/connect', async (req: Request, res: Response) => {
  try {
    const { url, token } = req.body as { url: string; token: string };
    if (!url || !token) {
      res.status(400).json({ success: false, error: { message: '请提供禅道地址和API Token' } });
      return;
    }

    const { ZenTaoImportService } = await import('../services/zentaoImportService');
    const service = new ZenTaoImportService({ url, token });
    const result = await service.connect();
    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { message: `连接禅道失败: ${error.message}` },
    });
  }
});

// POST /api/import/zentao/migrate - 执行禅道数据迁移
router.post('/import/zentao/migrate', async (req: Request, res: Response) => {
  try {
    const { url, token, mappings } = req.body as {
      url: string;
      token: string;
      mappings: { source: string; target: string }[];
    };
    const userId = (req as any).user?.id;
    if (!url || !token) {
      res.status(400).json({ success: false, error: { message: '请提供禅道地址和API Token' } });
      return;
    }
    if (!userId) {
      res.status(401).json({ success: false, error: { message: '请先登录' } });
      return;
    }

    const { ZenTaoImportService } = await import('../services/zentaoImportService');
    const service = new ZenTaoImportService({ url, token });
    const result = await service.migrate(userId, mappings);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: { message: `迁移失败: ${error.message}` },
    });
  }
});

export default router;