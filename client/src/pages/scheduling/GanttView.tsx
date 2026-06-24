import { useMemo, useState, useCallback, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Spin, Empty, Card, Row, Col, Statistic, Switch, Space, Typography, Segmented, Select, Tooltip as AntTooltip, Button, App } from 'antd';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { AnimatedCounter } from '@/components/ui';
import { useChartTheme } from '@/hooks/useChartTheme';
import { calculateCriticalPath } from './utils/criticalPath';
import {
  BarChartOutlined,
  FundOutlined,
  CalendarOutlined,
  FlagOutlined,
  SaveOutlined,
  DeleteOutlined,
  AimOutlined,
} from '@ant-design/icons';

const { Text } = Typography;

interface GanttTask {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done' | 'blocked';
  priority: 'low' | 'medium' | 'high' | 'critical';
  startDate: string;
  endDate: string;
  progress?: number;
  estimatedHours?: number;
  assignees?: Array<{ id: string; username: string }>;
  dependencies?: Array<{
    id: string;
    type: string;
    targetTask: { id: string; title: string; status: string; priority: string };
  }>;
}

interface Milestone {
  id: string;
  name: string;
  dueDate: string;
  status: string;
}

interface BaselineItem {
  id: string;
  name: string;
  projectId: string;
  snapshotData: string;
  createdAt: string;
}

interface BaselineSnapshot {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  status: string;
  progress: number;
  priority: string;
}

const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c',
  in_progress: '#0891b2',
  done: '#52c41a',
  blocked: '#ff4d4f',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: '#8c8c8c',
  medium: '#0891b2',
  high: '#fa8c16',
  critical: '#ff4d4f',
};

const STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
};

const PRIORITY_LABELS: Record<string, string> = {
  low: '低',
  medium: '中',
  high: '高',
  critical: '紧急',
};

type ColorMode = 'status' | 'priority';

interface GanttViewProps {
  projectId?: string;
  embedded?: boolean;
  onEditTask?: (task: GanttTask) => void;
}

const GanttView: FC<GanttViewProps> = ({ projectId, embedded: _embedded = false, onEditTask }) => {
  const { message } = App.useApp();
  const { chartTheme } = useChartTheme();
  const queryClient = useQueryClient();
  const [showComparison, setShowComparison] = useState(false);
  const [colorMode, setColorMode] = useState<ColorMode>('status');
  const [progressDisplay, setProgressDisplay] = useState<'bar' | 'none'>('bar');
  const [showCriticalPath, setShowCriticalPath] = useState(false);
  const [selectedBaselineId, setSelectedBaselineId] = useState<string | undefined>(undefined);

  const { data: tasks = [], isLoading: taskLoading } = useQuery({
    queryKey: ['gantt-tasks', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<GanttTask[]>>(
        `/api/projects/${projectId}/tasks`,
      );
      return (res.data.data || []).filter(
        (t) => t.startDate && t.endDate,
      );
    },
    enabled: !!projectId,
  });

  const { data: milestones = [], isLoading: milestoneLoading } = useQuery({
    queryKey: ['gantt-milestones', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<Milestone[]>>(
        `/api/projects/${projectId}/milestones`,
      );
      return res.data.data || [];
    },
    enabled: !!projectId,
  });

  const { data: baselines = [], isLoading: _baselineLoading } = useQuery({
    queryKey: ['baselines', projectId],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await api.get<ApiResponse<BaselineItem[]>>(
        `/api/projects/${projectId}/baselines`,
      );
      return res.data.data || [];
    },
    enabled: !!projectId,
  });

  const saveBaselineMutation = useMutation({
    mutationFn: async (name?: string) => {
      const res = await api.post<ApiResponse<BaselineItem>>(
        `/api/projects/${projectId}/baselines`,
        { name },
      );
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['baselines', projectId] });
      message.success('基线保存成功');
    },
    onError: () => {
      message.error('基线保存失败');
    },
  });

  const deleteBaselineMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/baselines/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['baselines', projectId] });
      if (selectedBaselineId) setSelectedBaselineId(undefined);
      message.success('基线已删除');
    },
    onError: () => {
      message.error('删除基线失败');
    },
  });

  const criticalPathResult = useMemo(() => {
    if (!showCriticalPath || tasks.length === 0) {
      return { criticalPathIds: [] as string[], totalDuration: 0, taskSlack: {} as Record<string, number> };
    }
    const taskNodes = tasks.map(t => ({
      id: t.id,
      title: t.title,
      startDate: t.startDate,
      endDate: t.endDate,
      duration: dayjs(t.endDate).diff(dayjs(t.startDate), 'day') + 1,
      dependencies: (t.dependencies || []).map(d => ({
        dependsOnId: d.targetTask.id,
        type: d.type,
      })),
    }));
    return calculateCriticalPath(taskNodes);
  }, [tasks, showCriticalPath]);

  const baselineSnapshotMap = useMemo(() => {
    if (!selectedBaselineId) return new Map<string, BaselineSnapshot>();
    const baseline = baselines.find(b => b.id === selectedBaselineId);
    if (!baseline) return new Map<string, BaselineSnapshot>();
    try {
      const snapshots: BaselineSnapshot[] = JSON.parse(baseline.snapshotData);
      return new Map(snapshots.map(s => [s.id, s]));
    } catch {
      return new Map<string, BaselineSnapshot>();
    }
  }, [selectedBaselineId, baselines]);

  const isLoading = taskLoading || milestoneLoading;

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'done').length;
    const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
    const overdue = tasks.filter(
      (t) => t.status !== 'done' && t.endDate && dayjs(t.endDate).isBefore(dayjs(), 'day'),
    ).length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
    const avgProgress = total > 0
      ? Math.round(tasks.reduce((sum, t) => sum + (t.progress || 0), 0) / total)
      : 0;
    return { total, completed, inProgress, overdue, completionRate, avgProgress };
  }, [tasks]);

  const handleChartClick = useCallback((params: any) => {
    if (!onEditTask) return;
    const data = params.data;
    if (!data || !Array.isArray(data)) return;
    const isMilestone = data[4] === 1;
    if (isMilestone) return;
    const taskId = data[10] as string | undefined;
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId);
    if (task) onEditTask(task);
  }, [onEditTask, tasks]);

  const option: EChartsOption = useMemo(() => {
    if ((!tasks || tasks.length === 0) && (!milestones || milestones.length === 0)) return {} as EChartsOption;

    const allDates: number[] = [];

    tasks.forEach((t) => {
      allDates.push(dayjs(t.startDate).valueOf(), dayjs(t.endDate).valueOf());
    });

    milestones.forEach((m) => {
      if (m.dueDate) {
        allDates.push(dayjs(m.dueDate).valueOf());
      }
    });

    if (selectedBaselineId && baselineSnapshotMap.size > 0) {
      baselineSnapshotMap.forEach((snap) => {
        if (snap.startDate) allDates.push(dayjs(snap.startDate).valueOf());
        if (snap.endDate) allDates.push(dayjs(snap.endDate).valueOf());
      });
    }

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);

    const yLabels: string[] = [
      ...tasks.map((t) => t.title),
      ...milestones.filter((m) => m.dueDate).map((m) => `🔶 ${m.name}`),
    ];

    const taskIdToIndex: Record<string, number> = {};
    tasks.forEach((t, idx) => {
      taskIdToIndex[t.id] = idx;
    });

    const today = dayjs().startOf('day').valueOf();
    const markLines: any = today >= minDate && today <= maxDate
      ? { data: [{ xAxis: today, label: { formatter: '今天', position: 'start', color: '#ff4d4f', fontSize: 11 } }] }
      : undefined;

    const _getColor = (task: GanttTask) => {
      if (colorMode === 'priority') return PRIORITY_COLORS[task.priority] || '#0891b2';
      return STATUS_COLORS[task.status] || '#0891b2';
    };

    const criticalPathSet = new Set(criticalPathResult.criticalPathIds);

    return {
      ...(chartTheme || {}),
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          const d = params.data as unknown[];
          if (!d || !Array.isArray(d)) return '';
          const isMilestone = d[4] === 1;
          if (isMilestone) {
            const name = d[5] as string;
            const date = d[6] as string;
            const s = d[3] as string;
            const statusMap: Record<string, string> = { completed: '已完成', in_progress: '进行中', pending: '待完成' };
            return `<strong>里程碑: ${name || '—'}</strong><br/>日期: ${date || '—'}<br/>状态: ${statusMap[s] || s}`;
          }
          const name = d[5] as string;
          const start = d[6] as string;
          const end = d[7] as string;
          const status = d[3] as string;
          const priority = d[11] as string;
          const progress = d[12] as number;
          const estimatedHours = d[8] as number | undefined;
          const depCount = d[9] as number | undefined;
          const assignees = d[13] as string | undefined;
          const isOverdue = status !== 'done' && end ? dayjs(end).isBefore(dayjs(), 'day') : false;
          const overdueTag = isOverdue ? '<br/><span style="color:#ff4d4f;font-weight:bold">⚠ 已延期</span>' : '';
          const progressStr = progress > 0 ? `<br/>进度: ${progress}%` : '';
          const hours = estimatedHours ? `<br/>预估工时: ${estimatedHours}h` : '';
          const depStr = depCount ? `<br/>依赖: ${depCount} 个任务` : '';
          const assigneeStr = assignees ? `<br/>指派: ${assignees}` : '';
          const duration = start && end ? (dayjs(end).diff(dayjs(start), 'day') + 1) : 0;
          const durationStr = duration > 0 ? ` (${duration}天)` : '';

          const taskId = d[10] as string;
          let criticalTag = '';
          if (showCriticalPath && criticalPathSet.has(taskId)) {
            criticalTag = '<br/><span style="color:#ff4d4f;font-weight:bold">🔴 关键路径</span>';
          }
          if (showCriticalPath && !criticalPathSet.has(taskId)) {
            const slack = criticalPathResult.taskSlack[taskId];
            if (slack !== undefined) {
              criticalTag = `<br/><span style="color:#8c8c8c">浮动时间: ${slack}天</span>`;
            }
          }

          let baselineInfo = '';
          if (selectedBaselineId && baselineSnapshotMap.has(taskId)) {
            const snap = baselineSnapshotMap.get(taskId)!;
            const bStart = snap.startDate ? dayjs(snap.startDate).format('YYYY-MM-DD') : '—';
            const bEnd = snap.endDate ? dayjs(snap.endDate).format('YYYY-MM-DD') : '—';
            let deviation = '';
            if (snap.endDate && end) {
              const diff = dayjs(end).diff(dayjs(snap.endDate), 'day');
              if (diff > 0) deviation = `<br/><span style="color:#ff4d4f">延期: +${diff}天</span>`;
              else if (diff < 0) deviation = `<br/><span style="color:#52c41a">提前: ${diff}天</span>`;
              else deviation = '<br/><span style="color:#8c8c8c">无偏差</span>';
            }
            baselineInfo = `<br/>基线: ${bStart} ~ ${bEnd}${deviation}`;
          }

          return `<strong>${name || '—'}</strong><br/>
                  状态: ${STATUS_LABELS[status] || status || '—'}<br/>
                  优先级: ${PRIORITY_LABELS[priority] || priority || '—'}<br/>
                  起止: ${start || '—'} ~ ${end || '—'}${durationStr}${overdueTag}${progressStr}${hours}${depStr}${assigneeStr}${criticalTag}${baselineInfo}`;
        },
      },
      grid: {
        left: 200,
        right: 40,
        top: 20,
        bottom: 60,
        containLabel: false,
      },
      dataZoom: [
        {
          type: 'slider',
          xAxisIndex: 0,
          bottom: 10,
          height: 25,
          start: 0,
          end: 100,
        },
        {
          type: 'inside',
          xAxisIndex: 0,
        },
      ],
      xAxis: {
        type: 'time',
        min: minDate,
        max: maxDate,
        axisLabel: {
          formatter: '{MM}-{dd}',
          fontSize: 11,
        },
        splitLine: { show: true, lineStyle: { color: '#f0f0f0', type: 'dashed' } },
      },
      yAxis: {
        type: 'category',
        data: yLabels,
        axisLabel: {
          width: 180,
          overflow: 'truncate',
          fontSize: 12,
        },
        inverse: true,
      },
      series: [
        {
          type: 'custom',
          markLine: markLines
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { color: '#ff4d4f', type: 'dashed', width: 2 },
                ...markLines,
              }
            : undefined,
          renderItem: (_params: unknown, api: any) => {
            const categoryIndex = api.value(0) as number;
            const startVal = api.coord([api.value(1), categoryIndex]);
            const endVal = api.coord([api.value(2), categoryIndex]);
            const status = api.value(3) as string;
            const isMilestone = api.value(4) as boolean;
            const priority = api.value(11) as string;
            const progress = api.value(12) as number;
            const taskId = api.value(10) as string;

            const barHeight = 22;

            if (isMilestone) {
              return {
                type: 'group',
                children: [
                  {
                    type: 'polygon',
                    shape: {
                      points: [
                        [startVal[0], startVal[1] - 8],
                        [startVal[0] + 8, startVal[1]],
                        [startVal[0], startVal[1] + 8],
                        [startVal[0] - 8, startVal[1]],
                      ],
                    },
                    style: { fill: '#fa8c16' },
                  },
                ],
              };
            }

            const color = colorMode === 'priority'
              ? (PRIORITY_COLORS[priority] || '#0891b2')
              : (STATUS_COLORS[status] || '#0891b2');
            const barWidth = Math.max(endVal[0] - startVal[0], 4);
            const isCritical = showCriticalPath && criticalPathSet.has(taskId);

            const children: any[] = [];

            if (selectedBaselineId && baselineSnapshotMap.has(taskId)) {
              const snap = baselineSnapshotMap.get(taskId)!;
              if (snap.startDate && snap.endDate) {
                const bStartCoord = api.coord([dayjs(snap.startDate).valueOf(), categoryIndex]);
                const bEndCoord = api.coord([dayjs(snap.endDate).valueOf(), categoryIndex]);
                const bBarWidth = Math.max(bEndCoord[0] - bStartCoord[0], 4);
                const baselineBarHeight = 10;
                children.push({
                  type: 'rect',
                  shape: {
                    x: bStartCoord[0],
                    y: startVal[1] + barHeight / 2 + 2,
                    width: bBarWidth,
                    height: baselineBarHeight,
                  },
                  style: {
                    fill: '#d9d9d9',
                    opacity: 0.5,
                    borderRadius: 2,
                  },
                });
                if (bBarWidth > 40) {
                  children.push({
                    type: 'text',
                    style: {
                      x: bStartCoord[0] + 4,
                      y: startVal[1] + barHeight / 2 + 2 + baselineBarHeight / 2,
                      text: '基线',
                      fill: '#8c8c8c',
                      fontSize: 9,
                      textAlign: 'left',
                      textVerticalAlign: 'middle',
                    },
                  });
                }
                const endDiff = dayjs(tasks[categoryIndex]?.endDate).diff(dayjs(snap.endDate), 'day');
                if (endDiff !== 0 && barWidth > 20 && bBarWidth > 20) {
                  const currentEndX = endVal[0];
                  const baselineEndX = bEndCoord[0];
                  const arrowY = startVal[1] + barHeight / 2 + 2 + baselineBarHeight / 2;
                  children.push({
                    type: 'line',
                    shape: {
                      x1: baselineEndX,
                      y1: arrowY,
                      x2: currentEndX,
                      y2: arrowY,
                    },
                    style: {
                      stroke: endDiff > 0 ? '#ff4d4f' : '#52c41a',
                      lineWidth: 2,
                      lineDash: [4, 3],
                    },
                  });
                  if (Math.abs(currentEndX - baselineEndX) > 15) {
                    const midX = (currentEndX + baselineEndX) / 2;
                    children.push({
                      type: 'text',
                      style: {
                        x: midX,
                        y: arrowY - 8,
                        text: `${endDiff > 0 ? '+' : ''}${endDiff}天`,
                        fill: endDiff > 0 ? '#ff4d4f' : '#52c41a',
                        fontSize: 9,
                        fontWeight: 600,
                        textAlign: 'center',
                        textVerticalAlign: 'bottom',
                      },
                    });
                  }
                }
              }
            }

            children.push({
              type: 'rect',
              shape: {
                x: startVal[0],
                y: startVal[1] - barHeight / 2,
                width: barWidth,
                height: barHeight,
              },
              style: {
                fill: color,
                opacity: 0.2,
                borderRadius: 4,
              },
            });

            if (progressDisplay === 'bar' && progress > 0 && progress < 100) {
              const progressWidth = barWidth * (progress / 100);
              children.push({
                type: 'rect',
                shape: {
                  x: startVal[0],
                  y: startVal[1] - barHeight / 2,
                  width: progressWidth,
                  height: barHeight,
                },
                style: {
                  fill: color,
                  opacity: 0.7,
                  borderRadius: 4,
                },
              });
            } else if (progress >= 100 || status === 'done') {
              children.push({
                type: 'rect',
                shape: {
                  x: startVal[0],
                  y: startVal[1] - barHeight / 2,
                  width: barWidth,
                  height: barHeight,
                },
                style: {
                  fill: color,
                  opacity: 0.85,
                  borderRadius: 4,
                },
              });
            } else if (progressDisplay === 'none') {
              children.push({
                type: 'rect',
                shape: {
                  x: startVal[0],
                  y: startVal[1] - barHeight / 2,
                  width: barWidth,
                  height: barHeight,
                },
                style: {
                  fill: color,
                  opacity: 0.6,
                  borderRadius: 4,
                },
              });
            }

            if (isCritical) {
              children.push({
                type: 'rect',
                shape: {
                  x: startVal[0],
                  y: startVal[1] - barHeight / 2,
                  width: barWidth,
                  height: barHeight,
                },
                style: {
                  fill: 'transparent',
                  stroke: '#ff4d4f',
                  lineWidth: 2.5,
                  borderRadius: 4,
                  lineDash: [0],
                },
              });
            }

            if (barWidth > 60) {
              children.push({
                type: 'text',
                style: {
                  x: startVal[0] + 6,
                  y: startVal[1],
                  text: progress > 0 ? `${progress}%` : '',
                  fill: '#fff',
                  fontSize: 10,
                  fontWeight: 600,
                  textAlign: 'left',
                  textVerticalAlign: 'middle',
                },
              });
            }

            return {
              type: 'group',
              children,
            };
          },
          encode: {
            x: [1, 2],
            y: 0,
          },
          data: [
            ...tasks.map((t, idx) => [
              idx,
              dayjs(t.startDate).valueOf(),
              dayjs(t.endDate).valueOf(),
              t.status,
              0,
              t.title,
              dayjs(t.startDate).format('YYYY-MM-DD'),
              dayjs(t.endDate).format('YYYY-MM-DD'),
              t.estimatedHours,
              (t.dependencies || []).length,
              t.id,
              t.priority,
              t.progress || 0,
              t.assignees?.map((a) => a.username).join(', ') || '',
            ]),
            ...milestones
              .filter((m) => m.dueDate)
              .map((m, idx) => [
                tasks.length + idx,
                dayjs(m.dueDate).valueOf(),
                dayjs(m.dueDate).valueOf(),
                m.status,
                1,
                m.name,
                dayjs(m.dueDate).format('YYYY-MM-DD'),
                dayjs(m.dueDate).format('YYYY-MM-DD'),
                undefined,
                undefined,
                m.id,
                '',
                0,
                '',
              ]),
          ],
        },
        ...(tasks.some((t) => (t.dependencies || []).length > 0)
          ? [
              {
                type: 'lines' as const,
                coordinateSystem: 'cartesian2d' as const,
                polyline: false,
                lineStyle: {
                  color: 'var(--color-text-quaternary, #bfbfbf)',
                  width: 1.5,
                  type: 'solid' as const,
                  curveness: 0.2,
                },
                effect: {
                  show: true,
                  symbol: 'arrow',
                  symbolSize: 8,
                  color: 'var(--color-text-quaternary, #bfbfbf)',
                },
                tooltip: {
                  formatter: (params: any) => {
                    const data = params.data;
                    if (!data) return '';
                    const depType = data.depType || 'FS';
                    const depTypeName: Record<string, string> = {
                      FS: '完成→开始 (FS)',
                      FF: '完成→完成 (FF)',
                      SS: '开始→开始 (SS)',
                      SF: '开始→完成 (SF)',
                    };
                    const fromName = data.fromName || '';
                    const toName = data.toName || '';
                    const isCritical = data.isCritical;
                    return `<strong>${depTypeName[depType] || depType}</strong><br/>${fromName} → ${toName}${isCritical ? '<br/><span style="color:#ff4d4f;font-weight:bold">关键路径</span>' : ''}`;
                  },
                },
                data: tasks.flatMap((t) => {
                  const deps = t.dependencies || [];
                  return deps
                    .filter((dep) => taskIdToIndex[dep.targetTask.id] !== undefined)
                    .map((dep) => {
                      const targetIdx = taskIdToIndex[dep.targetTask.id];
                      const depType = dep.type || 'FS';
                      const isCriticalEdge = showCriticalPath
                        && criticalPathSet.has(t.id)
                        && criticalPathSet.has(dep.targetTask.id);

                      // 根据依赖类型计算连线的起止坐标
                      // FS: 前置任务结束 → 后置任务开始
                      // FF: 前置任务结束 → 后置任务结束
                      // SS: 前置任务开始 → 后置任务开始
                      // SF: 前置任务开始 → 后置任务结束
                      let fromX: number;
                      let toX: number;

                      switch (depType) {
                        case 'FF':
                          fromX = dayjs(t.endDate).valueOf();
                          toX = dayjs(tasks[targetIdx].endDate).valueOf();
                          break;
                        case 'SS':
                          fromX = dayjs(t.startDate).valueOf();
                          toX = dayjs(tasks[targetIdx].startDate).valueOf();
                          break;
                        case 'SF':
                          fromX = dayjs(t.startDate).valueOf();
                          toX = dayjs(tasks[targetIdx].endDate).valueOf();
                          break;
                        case 'FS':
                        default:
                          fromX = dayjs(t.endDate).valueOf();
                          toX = dayjs(tasks[targetIdx].startDate).valueOf();
                          break;
                      }

                      return {
                        coords: [
                          [fromX, tasks.indexOf(t)],
                          [toX, targetIdx],
                        ],
                        lineStyle: isCriticalEdge
                          ? { color: '#ff4d4f', width: 2.5, type: 'solid' as const }
                          : { color: 'var(--color-text-quaternary, #bfbfbf)', width: 1.5, type: 'solid' as const },
                        effect: isCriticalEdge
                          ? { show: true, symbol: 'arrow', symbolSize: 10, color: '#ff4d4f' }
                          : { show: true, symbol: 'arrow', symbolSize: 7, color: 'var(--color-text-quaternary, #bfbfbf)' },
                        depType,
                        fromName: t.title,
                        toName: tasks[targetIdx].title,
                        isCritical: isCriticalEdge,
                      };
                    });
                }),
              } as any,
            ]
          : []),
      ],
    };
  }, [tasks, milestones, colorMode, progressDisplay, chartTheme, showCriticalPath, criticalPathResult, selectedBaselineId, baselineSnapshotMap]);

  if (!projectId) {
    return <Empty description="请选择项目查看甘特图" />;
  }

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (tasks.length === 0 && milestones.length === 0) {
    return <Empty description="暂无任务和里程碑数据" />;
  }

  const totalItems = tasks.length + milestones.length;

  const colorLegend = colorMode === 'status'
    ? Object.entries(STATUS_COLORS).map(([key, color]) => (
        <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
          {STATUS_LABELS[key] || key}
        </span>
      ))
    : Object.entries(PRIORITY_COLORS).map(([key, color]) => (
        <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
          {PRIORITY_LABELS[key] || key}
        </span>
      ));

  return (
    <div>
      {showComparison && (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={12} sm={4}>
              <Statistic title="任务总数" value={stats.total} styles={{ content: { fontSize: 20 } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={600} />} />
            </Col>
            <Col xs={12} sm={4}>
              <Statistic title="已完成" value={stats.completed} styles={{ content: { fontSize: 20, color: '#52c41a' } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={600} easing="easeOutBounce" />} />
            </Col>
            <Col xs={12} sm={4}>
              <Statistic title="进行中" value={stats.inProgress} styles={{ content: { fontSize: 20, color: '#0891b2' } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={600} />} />
            </Col>
            <Col xs={12} sm={4}>
              <Statistic title="已完成率" value={stats.completionRate} suffix="%" styles={{ content: { fontSize: 20, color: stats.completionRate === 100 ? '#52c41a' : '#0891b2' } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={600} suffix="%" />} />
            </Col>
            <Col xs={12} sm={4}>
              <Statistic title="已延期" value={stats.overdue} styles={{ content: { fontSize: 20, color: stats.overdue > 0 ? '#ff4d4f' : '#52c41a' } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={300} easing="easeOutElastic" />} />
            </Col>
            <Col xs={12} sm={4}>
              <Statistic title="平均进度" value={stats.avgProgress} suffix="%" styles={{ content: { fontSize: 20 } }}
                formatter={(v) => <AnimatedCounter value={Number(v)} duration={600} suffix="%" />} />
            </Col>
          </Row>
        </Card>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Space size={12} wrap>
          <Segmented
            size="small"
            value={colorMode}
            onChange={(v) => setColorMode(v as ColorMode)}
            options={[
              { value: 'status', label: <Space size={4}><BarChartOutlined />按状态</Space> },
              { value: 'priority', label: <Space size={4}><FlagOutlined />按优先级</Space> },
            ]}
          />
          <Segmented
            size="small"
            value={progressDisplay}
            onChange={(v) => setProgressDisplay(v as 'bar' | 'none')}
            options={[
              { value: 'bar', label: <Space size={4}><FundOutlined />进度条</Space> },
              { value: 'none', label: <Space size={4}><CalendarOutlined />简洁</Space> },
            ]}
          />
        </Space>
        <Space size={12} wrap>
          <Space>
            <Text style={{ fontSize: 12 }}>计划vs实际</Text>
            <Switch size="small" checked={showComparison} onChange={setShowComparison} />
          </Space>
          <Space>
            <Text style={{ fontSize: 12 }}><AimOutlined /> 关键路径</Text>
            <Switch size="small" checked={showCriticalPath} onChange={setShowCriticalPath} />
          </Space>
          <Select
            size="small"
            style={{ width: 160 }}
            placeholder="选择基线对比"
            allowClear
            value={selectedBaselineId}
            onChange={setSelectedBaselineId}
            options={baselines.map(b => ({
              value: b.id,
              label: `${b.name} (${dayjs(b.createdAt).format('MM-DD HH:mm')})`,
            }))}
          />
          <AntTooltip title="删除选中基线">
            <Button
              size="small"
              icon={<DeleteOutlined />}
              disabled={!selectedBaselineId}
              onClick={() => {
                if (selectedBaselineId) deleteBaselineMutation.mutate(selectedBaselineId);
              }}
              danger
            />
          </AntTooltip>
          <Button
            size="small"
            icon={<SaveOutlined />}
            onClick={() => saveBaselineMutation.mutate()}
            loading={saveBaselineMutation.isPending}
          >
            保存基线
          </Button>
        </Space>
      </div>

      <LazyChart
        option={option}
        style={{ height: Math.max(400, totalItems * 40 + 100) }}
        notMerge
        lazyUpdate
        onEvents={{ click: handleChartClick }}
      />

      <div
        style={{
          display: 'flex',
          gap: 24,
          marginTop: 12,
          justifyContent: 'center',
          flexWrap: 'wrap',
        }}
      >
        {colorLegend}
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span
            style={{
              display: 'inline-block',
              width: 0,
              height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderBottom: '10px solid #fa8c16',
            }}
          />
          里程碑
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span
            style={{
              display: 'inline-block',
              width: 16,
              height: 0,
              borderTop: '2px dashed #ff4d4f',
            }}
          />
          今天
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span
            style={{
              display: 'inline-block',
              width: 16,
              height: 0,
              borderTop: '2px solid var(--color-text-quaternary, #bfbfbf)',
            }}
          />
          依赖关系
        </span>
        {showCriticalPath && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span
              style={{
                display: 'inline-block',
                width: 14,
                height: 10,
                borderRadius: 2,
                border: '2.5px solid #ff4d4f',
                backgroundColor: 'transparent',
              }}
            />
            关键路径
          </span>
        )}
        {selectedBaselineId && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span
              style={{
                display: 'inline-block',
                width: 14,
                height: 8,
                borderRadius: 2,
                backgroundColor: '#d9d9d9',
                opacity: 0.5,
              }}
            />
            基线
          </span>
        )}
      </div>
    </div>
  );
};

export default GanttView;
