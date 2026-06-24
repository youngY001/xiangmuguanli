import dayjs from 'dayjs';
import type { Task } from '../types';
import { PRIORITY_CONFIG } from '../types';

/** 将任务列表导出为 CSV 文件并触发下载 */
export function exportTasksToCSV(
  tasks: Task[],
  statusConfig: Record<string, { color: string; label: string }>,
  filename?: string,
): void {
  // CSV 表头
  const headers = [
    '标题',
    '状态',
    '优先级',
    '指派人',
    '标签',
    '开始日期',
    '结束日期',
    '进度(%)',
    '预估工时(h)',
    '故事点',
    '关联需求',
    '父任务ID',
  ];

  // 转义 CSV 单元格（处理逗号、引号、换行）
  const escapeCSV = (val: string): string => {
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  // 构建数据行
  const rows = tasks.map((task) => {
    const statusLabel = statusConfig[task.status]?.label || task.status;
    const priorityLabel = PRIORITY_CONFIG[task.priority]?.label || task.priority;
    const assignees = task.assignees?.map((a) => a.username).join(';') || '';
    const tags = task.tags?.map((t) => t.name).join(';') || '';
    const startDate = task.startDate ? dayjs(task.startDate).format('YYYY-MM-DD') : '';
    const endDate = task.endDate ? dayjs(task.endDate).format('YYYY-MM-DD') : '';

    return [
      task.title,
      statusLabel,
      priorityLabel,
      assignees,
      tags,
      startDate,
      endDate,
      String(task.progress || 0),
      task.estimatedHours ? String(task.estimatedHours) : '',
      task.storyPoints ? String(task.storyPoints) : '',
      task.requirementId || '',
      task.parentId || '',
    ].map(escapeCSV);
  });

  // 添加 BOM 确保 Excel 正确识别 UTF-8 编码
  const BOM = '\uFEFF';
  const csvContent = BOM + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `任务导出_${dayjs().format('YYYYMMDD_HHmm')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** 导出当前筛选的任务列表（附带统计信息） */
export function exportTasksWithStats(
  tasks: Task[],
  statusConfig: Record<string, { color: string; label: string }>,
  filename?: string,
): void {
  // 统计数据摘要
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'done').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const blocked = tasks.filter((t) => t.status === 'blocked').length;
  const overdue = tasks.filter(
    (t) => t.status !== 'done' && t.endDate && dayjs(t.endDate).isBefore(dayjs(), 'day'),
  ).length;

  const BOM = '\uFEFF';
  const statsLines = [
    '统计信息',
    `总任务数,${total}`,
    `已完成,${completed}`,
    `进行中,${inProgress}`,
    `已阻塞,${blocked}`,
    `已延期,${overdue}`,
    `完成率,${total > 0 ? Math.round((completed / total) * 100) : 0}%`,
    '',
    '',
  ].join('\n');

  // 复用核心导出逻辑
  const headers = [
    '标题', '状态', '优先级', '指派人', '标签',
    '开始日期', '结束日期', '进度(%)', '预估工时(h)', '故事点',
  ];

  const escapeCSV = (val: string): string => {
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const rows = tasks.map((task) => {
    const statusLabel = statusConfig[task.status]?.label || task.status;
    const priorityLabel = PRIORITY_CONFIG[task.priority]?.label || task.priority;
    const assignees = task.assignees?.map((a) => a.username).join(';') || '';
    const tags = task.tags?.map((t) => t.name).join(';') || '';

    return [
      task.title, statusLabel, priorityLabel, assignees, tags,
      task.startDate ? dayjs(task.startDate).format('YYYY-MM-DD') : '',
      task.endDate ? dayjs(task.endDate).format('YYYY-MM-DD') : '',
      String(task.progress || 0),
      task.estimatedHours ? String(task.estimatedHours) : '',
      task.storyPoints ? String(task.storyPoints) : '',
    ].map(escapeCSV);
  });

  const csvContent =
    BOM + statsLines + headers.join(',') + '\n' + rows.map((r) => r.join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `任务导出_${dayjs().format('YYYYMMDD_HHmm')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}