import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { exportProjectData, importProjectData, exportSystemData } from '../services/backupService';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// GET /api/projects/:projectId/backup - 导出项目备份
router.get(
  '/projects/:projectId/backup',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params as { projectId: string };

      // 验证项目存在
      const project = await prisma.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });

      if (!project) {
        res.status(404).json({ success: false, error: { message: '项目不存在' } });
        return;
      }

      const data = await exportProjectData(projectId);

      // 设置 JSON 文件下载头
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `project-${project.name}-backup-${timestamp}.json`;

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.json({ success: true, data });
    } catch (error) {
      logger.error({ err: error }, '导出项目备份失败:');
      res.status(500).json({ success: false, error: { message: '导出项目备份失败' } });
    }
  }
);

// POST /api/projects/:projectId/restore - 从备份恢复
router.post(
  '/projects/:projectId/restore',
  authorize('manage', 'Project'),
  async (req: Request, res: Response) => {
    try {
      const { projectId } = req.params as { projectId: string };
      const backupData = req.body;

      if (!backupData || !backupData.data) {
        res.status(400).json({ success: false, error: { message: '无效的备份数据' } });
        return;
      }

      // 验证项目存在
      const project = await prisma.project.findFirst({
        where: { id: projectId, deletedAt: null },
      });

      if (!project) {
        res.status(404).json({ success: false, error: { message: '项目不存在' } });
        return;
      }

      const result = await importProjectData(projectId, backupData.data);

      res.json({
        success: true,
        data: {
          message: '项目数据恢复成功',
          imported: result.imported,
        },
      });
    } catch (error: any) {
      logger.error({ err: error }, '恢复项目备份失败:');
      res.status(500).json({
        success: false,
        error: { message: error.message || '恢复项目备份失败' },
      });
    }
  }
);

// GET /api/system/backup - 全系统备份（仅admin）
router.get(
  '/system/backup',
  async (req: Request, res: Response) => {
    try {
      // 仅 admin 可执行
      if (req.user!.role !== 'admin') {
        res.status(403).json({ success: false, error: { message: '仅管理员可执行全系统备份' } });
        return;
      }

      const data = await exportSystemData();

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `system-backup-${timestamp}.json`;

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
      res.json({ success: true, data });
    } catch (error) {
      logger.error({ err: error }, '全系统备份失败:');
      res.status(500).json({ success: false, error: { message: '全系统备份失败' } });
    }
  }
);

export default router;