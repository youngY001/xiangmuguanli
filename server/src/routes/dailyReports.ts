import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { authenticate } from '../middleware/auth';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import logger from '../config/logger';

dayjs.extend(isoWeek);

const router = Router();
router.use(authenticate);

function getUserId(req: Request): string {
  return (req as any).user.id;
}

function getUserRole(req: Request): string {
  return (req as any).user.role || 'developer';
}

const WORK_TYPE_CN: Record<string, string> = {
  development: '\u5f00\u53d1',
  testing: '\u6d4b\u8bd5',
  design: '\u8bbe\u8ba1',
  meeting: '\u4f1a\u8bae',
  document: '\u6587\u6863',
  documentation: '\u6587\u6863',
  review: '\u8bc4\u5ba1',
  bugfix: '\u4fee\u590d',
  maintenance: '\u8fd0\u7ef4',
  other: '\u5176\u4ed6',
};

router.get('/daily-reports/stats', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { startDate, endDate } = req.query as any;

    const where: any = { userId, deletedAt: null };
    if (startDate || endDate) {
      where.reportDate = {};
      if (startDate) where.reportDate.gte = dayjs(startDate).startOf('day').toDate();
      if (endDate) where.reportDate.lte = dayjs(endDate).endOf('day').toDate();
    }

    const reports = await prisma.dailyReport.findMany({
      where,
      include: {
        items: { select: { workType: true, workHours: true, projectId: true } },
      },
    });

    const typeHours = new Map<string, number>();
    const projectHours = new Map<string, number>();
    let totalHours = 0;

    reports.forEach((r) => {
      r.items.forEach((item) => {
        const h = item.workHours || 0;
        totalHours += h;
        typeHours.set(item.workType, (typeHours.get(item.workType) || 0) + h);
        projectHours.set(item.projectId, (projectHours.get(item.projectId) || 0) + h);
      });
    });

    res.json({
      success: true,
      data: {
        reportCount: reports.length,
        totalHours,
        typeHours: Object.fromEntries(typeHours),
        projectHours: Object.fromEntries(projectHours),
      },
    });
  } catch (error) {
    logger.error({ err: error }, 'stats error:');
    res.status(500).json({ success: false, error: { message: 'get stats failed' } });
  }
});

router.get('/compiled-reports', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { type, projectId } = req.query as any;

    const where: any = { userId, deletedAt: null };
    if (type) where.type = type;
    if (projectId) where.projectId = projectId;

    const reports = await prisma.compiledReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
        project: { select: { id: true, name: true } },
      },
    });

    const data = reports.map((r) => ({
      ...r,
      currentVersion: r.versions[0] || null,
      versions: undefined,
    }));

    res.json({ success: true, data });
  } catch (error) {
    logger.error({ err: error }, 'compiled-reports list error:');
    res.status(500).json({ success: false, error: { message: 'get compiled reports failed' } });
  }
});

router.get('/compiled-reports/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.compiledReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        project: { select: { id: true, name: true } },
      },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }
    res.json({ success: true, data: report });
  } catch (error) {
    logger.error({ err: error }, 'compiled-reports detail error:');
    res.status(500).json({ success: false, error: { message: 'get report detail failed' } });
  }
});

router.post('/compiled-reports/:id/versions', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.compiledReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const { content, sourceType } = req.body;
    if (!content) {
      res.status(400).json({ success: false, error: { message: 'content required' } });
      return;
    }

    const maxVersion = await prisma.compiledReportVersion.aggregate({
      where: { compiledReportId: report.id },
      _max: { versionNumber: true },
    });

    const version = await prisma.compiledReportVersion.create({
      data: {
        compiledReportId: report.id,
        versionNumber: (maxVersion._max.versionNumber ?? 0) + 1,
        sourceType: sourceType || 'ai_processed',
        content,
      },
    });

    await prisma.compiledReport.update({
      where: { id: report.id },
      data: { status: sourceType === 'ai_processed' ? 'processed' : report.status },
    });

    res.status(201).json({ success: true, data: version });
  } catch (error) {
    logger.error({ err: error }, 'save version error:');
    res.status(500).json({ success: false, error: { message: 'save version failed' } });
  }
});

router.put('/compiled-reports/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.compiledReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const { title, status } = req.body;
    const data: any = {};
    if (title !== undefined) data.title = title;
    if (status !== undefined) data.status = status;

    const updated = await prisma.compiledReport.update({
      where: { id: report.id },
      data,
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, 'update compiled report error:');
    res.status(500).json({ success: false, error: { message: 'update compiled report failed' } });
  }
});

router.put('/compiled-reports/:id/publish', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.compiledReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const updated = await prisma.compiledReport.update({
      where: { id: report.id },
      data: { status: 'published' },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, 'publish error:');
    res.status(500).json({ success: false, error: { message: 'publish failed' } });
  }
});

router.delete('/compiled-reports/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.compiledReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }
    await prisma.compiledReport.update({
      where: { id: report.id },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, 'delete compiled report error:');
    res.status(500).json({ success: false, error: { message: 'delete failed' } });
  }
});

router.post('/daily-reports/compile/weekly', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { date } = req.body;
    const targetDate = dayjs(date || undefined);
    const weekStart = targetDate.startOf('isoWeek').toDate();
    const weekEnd = targetDate.endOf('isoWeek').toDate();

    const reports = await prisma.dailyReport.findMany({
      where: { userId, reportDate: { gte: weekStart, lte: weekEnd }, deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            task: { select: { id: true, title: true } },
            project: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { reportDate: 'asc' },
    });

    if (reports.length === 0) {
      res.status(400).json({ success: false, error: { message: 'no daily reports this week' } });
      return;
    }

    const allItems = reports.flatMap((r) => r.items.map((item) => ({ ...item, reportDate: r.reportDate })));
    let content = `# \u5468\u62a5 (${targetDate.startOf('isoWeek').format('MM/DD')} - ${targetDate.endOf('isoWeek').format('MM/DD')})\n\n`;
    content += `\u5171 ${reports.length} \u5929\u65e5\u62a5\uff0c${allItems.length} \u6761\u5de5\u4f5c\u8bb0\u5f55\n\n`;

    reports.forEach((r) => {
      content += `## ${dayjs(r.reportDate).format('MM\u6708DD\u65e5 dddd')}\n\n`;
      if (r.items.length === 0) { content += '\u6682\u65e0\u5de5\u4f5c\u8bb0\u5f55\n\n'; return; }
      const projGroups = new Map<string, any[]>();
      r.items.forEach((item) => {
        const pname = item.project?.name || '\u672a\u5206\u7c7b';
        if (!projGroups.has(pname)) projGroups.set(pname, []);
        projGroups.get(pname)!.push(item);
      });
      projGroups.forEach((items, pname) => {
        content += `### ${pname}\n`;
        items.forEach((item, idx) => {
          const hoursStr = item.workHours ? ` (${item.workHours}\u5c0f\u65f6)` : '';
          const points = item.workContent.split(/[;\uff1b]/).filter((p: string) => p.trim());
          if (points.length > 1) {
            content += `${idx + 1}. ${item.task?.title || WORK_TYPE_CN[item.workType] || item.workType}${hoursStr}\n`;
            points.forEach((p: string, pi: number) => { content += `   ${pi + 1}. ${p.trim()}\n`; });
          } else {
            content += `${idx + 1}. ${item.workContent}${hoursStr}\n`;
          }
        });
        content += '\n';
      });
    });

    const totalHours = allItems.reduce((sum, i) => sum + (i.workHours || 0), 0);
    content += `---\n\n**\u672c\u5468\u5408\u8ba1\u5de5\u65f6: ${totalHours}\u5c0f\u65f6**\n`;

    const compiled = await prisma.compiledReport.create({
      data: {
        userId, type: 'weekly', periodStart: weekStart, periodEnd: weekEnd,
        title: `Weekly ${targetDate.startOf('isoWeek').format('YYYY-MM-DD')} ~ ${targetDate.endOf('isoWeek').format('YYYY-MM-DD')}`,
      },
    });
    const version = await prisma.compiledReportVersion.create({
      data: { compiledReportId: compiled.id, versionNumber: 1, sourceType: 'compiled', content },
    });

    res.status(201).json({ success: true, data: { ...compiled, content, currentVersion: version, dailyReportCount: reports.length, totalItems: allItems.length, totalHours } });
  } catch (error) {
    logger.error({ err: error }, 'compile weekly error:');
    res.status(500).json({ success: false, error: { message: 'compile weekly failed' } });
  }
});

router.post('/daily-reports/compile/monthly', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { date } = req.body;
    const targetDate = dayjs(date || undefined);
    const monthStart = targetDate.startOf('month').toDate();
    const monthEnd = targetDate.endOf('month').toDate();

    const reports = await prisma.dailyReport.findMany({
      where: { userId, reportDate: { gte: monthStart, lte: monthEnd }, deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            task: { select: { id: true, title: true } },
            project: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { reportDate: 'asc' },
    });

    if (reports.length === 0) {
      res.status(400).json({ success: false, error: { message: 'no daily reports this month' } });
      return;
    }

    const allItems = reports.flatMap((r) => r.items.map((item) => ({ ...item, reportDate: r.reportDate })));
    let content = `# \u6708\u62a5 (${targetDate.format('YYYY\u5e74MM\u6708')})\n\n`;
    content += `\u5171 ${reports.length} \u5929\u65e5\u62a5\uff0c${allItems.length} \u6761\u5de5\u4f5c\u8bb0\u5f55\n\n`;

    const weeks = new Map<string, any[]>();
    reports.forEach((r) => {
      const weekKey = `\u7b2c${dayjs(r.reportDate).isoWeek()}\u5468`;
      if (!weeks.has(weekKey)) weeks.set(weekKey, []);
      weeks.get(weekKey)!.push(r);
    });

    weeks.forEach((weekReports, weekKey) => {
      content += `## ${weekKey}\n\n`;
      weekReports.forEach((r) => {
        content += `### ${dayjs(r.reportDate).format('MM\u6708DD\u65e5 dddd')}\n`;
        const projGroups = new Map<string, any[]>();
        r.items.forEach((item: any) => {
          const pname = item.project?.name || '\u672a\u5206\u7c7b';
          if (!projGroups.has(pname)) projGroups.set(pname, []);
          projGroups.get(pname)!.push(item);
        });
        projGroups.forEach((items, pname) => {
          content += `**${pname}**\n`;
          items.forEach((item: any, idx: number) => {
            const hoursStr = item.workHours ? ` (${item.workHours}\u5c0f\u65f6)` : '';
            content += `${idx + 1}. ${item.workContent}${hoursStr}\n`;
          });
          content += '\n';
        });
      });
    });

    const totalHours = allItems.reduce((sum, i) => sum + (i.workHours || 0), 0);
    content += `---\n\n**\u672c\u6708\u5408\u8ba1\u5de5\u65f6: ${totalHours}\u5c0f\u65f6**\n`;

    const compiled = await prisma.compiledReport.create({
      data: {
        userId, type: 'monthly', periodStart: monthStart, periodEnd: monthEnd,
        title: `Monthly ${targetDate.format('YYYY年MM月')}`,
      },
    });
    const version = await prisma.compiledReportVersion.create({
      data: { compiledReportId: compiled.id, versionNumber: 1, sourceType: 'compiled', content },
    });

    res.status(201).json({ success: true, data: { ...compiled, content, currentVersion: version, dailyReportCount: reports.length, totalItems: allItems.length, totalHours } });
  } catch (error) {
    logger.error({ err: error }, 'compile monthly error:');
    res.status(500).json({ success: false, error: { message: 'compile monthly failed' } });
  }
});

router.post('/daily-reports/compile/project', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const userRole = getUserRole(req);
    const { projectId, startDate, endDate } = req.body;

    if (!projectId) {
      res.status(400).json({ success: false, error: { message: 'project required' } });
      return;
    }

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      res.status(404).json({ success: false, error: { message: 'project not found' } });
      return;
    }

    const where: any = { items: { some: { projectId } }, deletedAt: null };
    if (userRole !== 'admin') where.userId = userId;
    if (startDate || endDate) {
      where.reportDate = {};
      if (startDate) where.reportDate.gte = dayjs(startDate).startOf('day').toDate();
      if (endDate) where.reportDate.lte = dayjs(endDate).endOf('day').toDate();
    }

    const reports = await prisma.dailyReport.findMany({
      where,
      include: {
        items: {
          where: { projectId },
          orderBy: { sortOrder: 'asc' },
          include: {
            task: { select: { id: true, title: true } },
            project: { select: { id: true, name: true } },
          },
        },
        user: { select: { id: true, username: true } },
      },
      orderBy: { reportDate: 'asc' },
    });

    const allItems = reports.flatMap((r) =>
      r.items.map((item) => ({ ...item, reportDate: r.reportDate, username: r.user.username }))
    );

    let content = `# \u9879\u76ee\u6c47\u62a5 - ${project.name}\n\n`;
    content += `\u65f6\u95f4\u8303\u56f4: ${startDate || '\u5f00\u59cb'} ~ ${endDate || '\u73b0\u5728'}\n`;
    content += `\u5171 ${reports.length} \u6761\u65e5\u62a5\u8bb0\u5f55\uff0c${allItems.length} \u6761\u5de5\u4f5c\u6761\u76ee\n\n`;

    const userGroups = new Map<string, any[]>();
    allItems.forEach((item) => {
      const uname = (item as any).username || '\u672a\u77e5';
      if (!userGroups.has(uname)) userGroups.set(uname, []);
      userGroups.get(uname)!.push(item);
    });

    userGroups.forEach((items, username) => {
      content += `## ${username}\n\n`;
      items.forEach((item, idx) => {
        const hoursStr = item.workHours ? ` (${item.workHours}\u5c0f\u65f6)` : '';
        const dateStr = dayjs(item.reportDate).format('MM/DD');
        const points = item.workContent.split(/[;\uff1b]/).filter((p: string) => p.trim());
        if (points.length > 1) {
          content += `${idx + 1}. [${dateStr}] ${item.task?.title || WORK_TYPE_CN[item.workType] || item.workType}${hoursStr}\n`;
          points.forEach((p: string, pi: number) => { content += `   ${pi + 1}. ${p.trim()}\n`; });
        } else {
          content += `${idx + 1}. [${dateStr}] ${item.workContent}${hoursStr}\n`;
        }
      });
      content += '\n';
    });

    const totalHours = allItems.reduce((sum, i) => sum + (i.workHours || 0), 0);
    content += `---\n\n**\u9879\u76ee\u5408\u8ba1\u5de5\u65f6: ${totalHours}\u5c0f\u65f6**\n`;

    const compiled = await prisma.compiledReport.create({
      data: {
        userId, projectId, type: 'project',
        periodStart: startDate ? dayjs(startDate).toDate() : reports[0]?.reportDate || new Date(),
        periodEnd: endDate ? dayjs(endDate).toDate() : reports[reports.length - 1]?.reportDate || new Date(),
        title: `Project Report - ${project.name}`,
      },
    });
    const version = await prisma.compiledReportVersion.create({
      data: { compiledReportId: compiled.id, versionNumber: 1, sourceType: 'compiled', content },
    });

    res.status(201).json({ success: true, data: { ...compiled, content, currentVersion: version, dailyReportCount: reports.length, totalItems: allItems.length, totalHours } });
  } catch (error) {
    logger.error({ err: error }, 'compile project error:');
    res.status(500).json({ success: false, error: { message: 'compile project report failed' } });
  }
});

router.get('/daily-reports', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { startDate, endDate, search, page = '1', pageSize = '50' } = req.query as any;
    const pageNum = parseInt(page);
    const size = parseInt(pageSize);

    const where: any = { userId, deletedAt: null };
    if (startDate || endDate) {
      where.reportDate = {};
      if (startDate) where.reportDate.gte = dayjs(startDate as string).startOf('day').toDate();
      if (endDate) where.reportDate.lte = dayjs(endDate as string).endOf('day').toDate();
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { summary: { contains: search, mode: 'insensitive' } },
        { items: { some: { workContent: { contains: search, mode: 'insensitive' } } } },
      ];
    }

    const [reports, total] = await Promise.all([
      prisma.dailyReport.findMany({
        where,
        skip: (pageNum - 1) * size,
        take: size,
        orderBy: { reportDate: 'desc' },
        include: {
          items: {
            orderBy: { sortOrder: 'asc' },
            include: {
              task: { select: { id: true, title: true } },
              project: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.dailyReport.count({ where }),
    ]);

    const reportsWithStats = reports.map((r) => ({
      ...r,
      itemCount: r.items.length,
      totalHours: r.items.reduce((sum, i) => sum + (i.workHours || 0), 0),
    }));

    res.json({
      success: true,
      data: reportsWithStats,
      pagination: { page: pageNum, pageSize: size, total, totalPages: Math.ceil(total / size) },
    });
  } catch (error) {
    logger.error({ err: error }, 'daily-reports list error:');
    res.status(500).json({ success: false, error: { message: 'get daily reports failed' } });
  }
});

router.post('/daily-reports', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { reportDate, title } = req.body;

    if (!userId) {
      res.status(401).json({ success: false, error: { message: 'user not authenticated' } });
      return;
    }

    if (!reportDate) {
      res.status(400).json({ success: false, error: { message: 'date required' } });
      return;
    }

    const date = dayjs(reportDate).startOf('day').toDate();

    if (!dayjs(date).isValid()) {
      res.status(400).json({ success: false, error: { message: 'invalid date' } });
      return;
    }

    const existing = await prisma.dailyReport.findFirst({
      where: { userId, reportDate: date, deletedAt: null },
    });
    if (existing) {
      res.status(409).json({ success: false, error: { message: 'report already exists for this date' } });
      return;
    }

    const softDeleted = await prisma.dailyReport.findFirst({
      where: { userId, reportDate: date, deletedAt: { not: null } },
    });
    if (softDeleted) {
      const report = await prisma.dailyReport.update({
        where: { id: softDeleted.id },
        data: { deletedAt: null, title: title || `${dayjs(date).format('YYYY年MM月DD日')} 日报`, status: 'draft', summary: null, risks: null, notes: null },
      });
      res.status(201).json({ success: true, data: report });
      return;
    }

    const report = await prisma.dailyReport.create({
      data: {
        userId,
        reportDate: date,
        title: title || `${dayjs(date).format('YYYY年MM月DD日')} 日报`,
      },
    });

    res.status(201).json({ success: true, data: report });
  } catch (error) {
    logger.error({ err: error }, 'create daily report error:');
    res.status(500).json({ success: false, error: { message: 'create daily report failed', detail: String(error) } });
  }
});

router.get('/daily-reports/:date', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const dateParam = req.params.date as string;

    if (!dayjs(dateParam).isValid()) {
      res.status(400).json({ success: false, error: { message: 'invalid date' } });
      return;
    }

    const date = dayjs(dateParam).startOf('day').toDate();

    const report = await prisma.dailyReport.findFirst({
      where: { userId, reportDate: date, deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            task: { select: { id: true, title: true, status: true, progress: true } },
            project: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!report) {
      res.json({ success: true, data: null });
      return;
    }

    const grouped = new Map<string, any[]>();
    report.items.forEach((item) => {
      const key = item.projectId;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(item);
    });

    const projectGroups = Array.from(grouped.entries()).map(([, items]) => ({
      project: items[0].project,
      items,
      totalHours: items.reduce((sum: number, i: any) => sum + (i.workHours || 0), 0),
    }));

    res.json({
      success: true,
      data: {
        ...report,
        projectGroups,
        totalHours: report.items.reduce((sum: number, i: any) => sum + (i.workHours || 0), 0),
        itemCount: report.items.length,
      },
    });
  } catch (error) {
    logger.error({ err: error }, 'get daily report error:');
    res.status(500).json({ success: false, error: { message: 'get daily report failed' } });
  }
});

router.put('/daily-reports/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { title, summary, risks, notes, status } = req.body;

    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const data: any = {};
    if (title !== undefined) data.title = title;
    if (summary !== undefined) data.summary = summary;
    if (risks !== undefined) data.risks = risks;
    if (notes !== undefined) data.notes = notes;
    if (status !== undefined) data.status = status;

    const updated = await prisma.dailyReport.update({ where: { id: req.params.id as string }, data });
    res.json({ success: true, data: updated });
  } catch (error) {
    logger.error({ err: error }, 'update daily report error:');
    res.status(500).json({ success: false, error: { message: 'update daily report failed' } });
  }
});

router.delete('/daily-reports/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    await prisma.dailyReport.update({
      where: { id: req.params.id as string },
      data: { deletedAt: new Date() },
    });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, 'delete daily report error:');
    res.status(500).json({ success: false, error: { message: 'delete daily report failed' } });
  }
});

router.post('/daily-reports/:id/items', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const { projectId, taskId, workType, workContent, workHours, progressDelta } = req.body;
    if (!projectId || !workContent) {
      res.status(400).json({ success: false, error: { message: 'project and work content required' } });
      return;
    }

    const maxOrder = await prisma.dailyReportItem.aggregate({
      where: { reportId: report.id },
      _max: { sortOrder: true },
    });

    const item = await prisma.dailyReportItem.create({
      data: {
        reportId: report.id,
        projectId,
        taskId: taskId || null,
        sortOrder: (maxOrder._max.sortOrder ?? -1) + 1,
        workType: workType || 'development',
        workContent,
        workHours: workHours || null,
        progressDelta: progressDelta || null,
      },
      include: {
        task: { select: { id: true, title: true, status: true } },
        project: { select: { id: true, name: true } },
      },
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    logger.error({ err: error }, 'add item error:');
    res.status(500).json({ success: false, error: { message: 'add item failed' } });
  }
});

router.put('/daily-reports/:id/items/:itemId', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const existingItem = await prisma.dailyReportItem.findFirst({
      where: { id: req.params.itemId as string, reportId: report.id },
    });
    if (!existingItem) {
      res.status(404).json({ success: false, error: { message: 'item not found in this report' } });
      return;
    }

    const { workContent, workType, workHours, progressDelta, status, projectId, taskId } = req.body;
    const data: any = {};
    if (workContent !== undefined) data.workContent = workContent;
    if (workType !== undefined) data.workType = workType;
    if (workHours !== undefined) data.workHours = workHours;
    if (progressDelta !== undefined) data.progressDelta = progressDelta;
    if (status !== undefined) data.status = status;
    if (projectId !== undefined) data.projectId = projectId;
    if (taskId !== undefined) data.taskId = taskId || null;

    const item = await prisma.dailyReportItem.update({
      where: { id: req.params.itemId as string },
      data,
      include: {
        task: { select: { id: true, title: true, status: true } },
        project: { select: { id: true, name: true } },
      },
    });

    res.json({ success: true, data: item });
  } catch (error) {
    logger.error({ err: error }, 'update item error:');
    res.status(500).json({ success: false, error: { message: 'update item failed' } });
  }
});

router.delete('/daily-reports/:id/items/:itemId', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const existingItem = await prisma.dailyReportItem.findFirst({
      where: { id: req.params.itemId as string, reportId: report.id },
    });
    if (!existingItem) {
      res.status(404).json({ success: false, error: { message: 'item not found in this report' } });
      return;
    }

    await prisma.dailyReportItem.delete({ where: { id: req.params.itemId as string } });
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, 'delete item error:');
    res.status(500).json({ success: false, error: { message: 'delete item failed' } });
  }
});

router.patch('/daily-reports/:id/items/reorder', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const report = await prisma.dailyReport.findFirst({
      where: { id: req.params.id as string, userId, deletedAt: null },
    });
    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const { itemOrders } = req.body as { itemOrders: Array<{ id: string; sortOrder: number }> };
    await prisma.$transaction(
      itemOrders.map((o) =>
        prisma.dailyReportItem.update({ where: { id: o.id }, data: { sortOrder: o.sortOrder } })
      )
    );
    res.json({ success: true, data: null });
  } catch (error) {
    logger.error({ err: error }, 'reorder error:');
    res.status(500).json({ success: false, error: { message: 'reorder failed' } });
  }
});

router.get('/daily-reports/:date/export/csv', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const date = dayjs(req.params.date as string).startOf('day').toDate();

    const report = await prisma.dailyReport.findFirst({
      where: { userId, reportDate: date, deletedAt: null },
      include: {
        items: {
          orderBy: { sortOrder: 'asc' },
          include: {
            task: { select: { id: true, title: true } },
            project: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!report) {
      res.status(404).json({ success: false, error: { message: 'report not found' } });
      return;
    }

    const csvRows = ['No,Project,Task,Type,Content,Hours,Status'];
    report.items.forEach((item, idx) => {
      const content = item.workContent.replace(/"/g, '""');
      csvRows.push(`${idx + 1},"${item.project?.name || ''}","${item.task?.title || ''}","${item.workType}","${content}",${item.workHours || 0},"${item.status}"`);
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=daily-report-${dayjs(date).format('YYYY-MM-DD')}.csv`);
    res.send('\uFEFF' + csvRows.join('\n'));
  } catch (error) {
    logger.error({ err: error }, 'export csv error:');
    res.status(500).json({ success: false, error: { message: 'export failed' } });
  }
});

export default router;
