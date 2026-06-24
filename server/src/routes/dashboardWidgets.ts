import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import logger from '../config/logger';

const router = Router();

router.use(authenticate);

// 可用的 Widget 常量
export const AVAILABLE_WIDGETS = [
  { widgetKey: 'project_stats', label: '项目统计卡片', description: '展示项目数量和任务数统计' },
  { widgetKey: 'task_status_chart', label: '任务状态饼图', description: '任务在各状态的分布' },
  { widgetKey: 'daily_trend', label: '每日完成趋势', description: '近14天完成任务趋势图' },
  { widgetKey: 'delayed_tasks', label: '延期任务列表', description: '列出所有延期未完成的任务' },
  { widgetKey: 'upcoming_milestones', label: '即将到来的里程碑', description: '近期里程碑时间线' },
  { widgetKey: 'velocity_chart', label: '速度趋势图', description: 'Sprint速度变化趋势' },
  { widgetKey: 'sprint_burndown', label: 'Sprint燃尽图', description: '活跃Sprint的燃尽图' },
  { widgetKey: 'time_summary', label: '工时汇总', description: '本周工时统计汇总' },
  { widgetKey: 'project_progress', label: '项目进度条', description: '项目整体完成进度' },
];

// GET /api/users/me/dashboard-widgets - 获取当前用户的 Widget 配置
router.get('/users/me/dashboard-widgets', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    let widgets = await prisma.dashboardWidget.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
    });

    // 新用户：创建默认 Widget 配置
    if (widgets.length === 0) {
      const defaultWidgets = AVAILABLE_WIDGETS.map((w, index) => ({
        userId,
        widgetKey: w.widgetKey,
        position: index,
        config: {},
      }));

      await prisma.dashboardWidget.createMany({ data: defaultWidgets });

      widgets = await prisma.dashboardWidget.findMany({
        where: { userId },
        orderBy: { position: 'asc' },
      });
    }

    res.json({ success: true, data: { widgets, availableWidgets: AVAILABLE_WIDGETS } });
  } catch (error) {
    logger.error({ err: error }, '获取仪表盘 Widget 配置失败:');
    res.status(500).json({ success: false, error: { message: '获取仪表盘 Widget 配置失败' } });
  }
});

// PUT /api/users/me/dashboard-widgets - 批量更新 Widget 配置
router.put('/users/me/dashboard-widgets', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { widgets } = req.body as {
      widgets: Array<{ widgetKey: string; position: number; config?: Record<string, unknown> }>;
    };

    if (!widgets || !Array.isArray(widgets)) {
      res.status(400).json({ success: false, error: { message: 'widgets 必须为非空数组' } });
      return;
    }

    // 使用事务：先删除不在新列表中的，再 upsert
    await prisma.$transaction(async (tx) => {
      const newKeys = widgets.map((w) => w.widgetKey);

      // 删除不在新列表中的 widget
      await tx.dashboardWidget.deleteMany({
        where: {
          userId,
          widgetKey: { notIn: newKeys },
        },
      });

      // upsert 每个 widget
      for (const widget of widgets) {
        await tx.dashboardWidget.upsert({
          where: {
            userId_widgetKey: { userId, widgetKey: widget.widgetKey },
          },
          create: {
            userId,
            widgetKey: widget.widgetKey,
            position: widget.position,
            config: (widget.config || {}) as any,
          },
          update: {
            position: widget.position,
            config: (widget.config || {}) as any,
          },
        });
      }
    });

    const updatedWidgets = await prisma.dashboardWidget.findMany({
      where: { userId },
      orderBy: { position: 'asc' },
    });

    res.json({ success: true, data: { widgets: updatedWidgets, availableWidgets: AVAILABLE_WIDGETS } });
  } catch (error) {
    logger.error({ err: error }, '更新仪表盘 Widget 配置失败:');
    res.status(500).json({ success: false, error: { message: '更新仪表盘 Widget 配置失败' } });
  }
});

// GET /api/widgets/available - 获取可用 Widget 列表
router.get('/widgets/available', async (_req: Request, res: Response) => {
  res.json({ success: true, data: AVAILABLE_WIDGETS });
});

export default router;