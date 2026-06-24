import { useMemo, useState, type FC } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Spin, Empty, Space, Select } from 'antd';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { useChartTheme } from '@/hooks/useChartTheme';
import { PRIORITY_CONFIG } from '@/constants/status';

const PROJECT_COLORS = [
  '#0891b2', '#52c41a', '#fa8c16', '#9333ea', '#eb2f96',
  '#13c2c2', '#faad14', '#f5222d', '#2f54eb', '#a0d911',
];

interface CrossProjectTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  startDate?: string;
  endDate?: string;
  progress?: number;
  projectId: string;
  project: { id: string; name: string };
  assignees: Array<{ id: string; userId: string; user: { id: string; username: string; avatar?: string } }>;
}

interface CrossProjectMilestone {
  id: string;
  name: string;
  dueDate?: string;
  status: string;
  projectId: string;
  project: { id: string; name: string };
}

interface ProjectInfo {
  id: string;
  name: string;
  status: string;
}

const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c',
  in_progress: '#0891b2',
  done: '#52c41a',
  blocked: '#ff4d4f',
};

const STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: '#8c8c8c',
  medium: '#0891b2',
  high: '#fa8c16',
  critical: '#ff4d4f',
};

const CrossProjectGantt: FC = () => {
  const { chartTheme } = useChartTheme();
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [colorMode, setColorMode] = useState<'status' | 'priority' | 'project'>('project');

  const { data: projects = [], isLoading: projectsLoading } = useQuery({
    queryKey: ['cross-project-projects'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectInfo[]>>('/api/cross-project/projects');
      return res.data.data || [];
    },
  });

  const projectIdsParam = selectedProjectIds.length > 0 ? selectedProjectIds.join(',') : undefined;

  const { data: tasks = [], isLoading: tasksLoading } = useQuery({
    queryKey: ['cross-project-tasks-gantt', projectIdsParam],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (projectIdsParam) params.projectIds = projectIdsParam;
      const res = await api.get<ApiResponse<CrossProjectTask[]>>('/api/cross-project/tasks', { params });
      return (res.data.data || []).filter(t => t.startDate && t.endDate);
    },
  });

  const { data: milestones = [], isLoading: milestonesLoading } = useQuery({
    queryKey: ['cross-project-milestones', projectIdsParam],
    queryFn: async () => {
      const params: Record<string, string> = {};
      if (projectIdsParam) params.projectIds = projectIdsParam;
      const res = await api.get<ApiResponse<CrossProjectMilestone[]>>('/api/cross-project/milestones', { params });
      return res.data.data || [];
    },
  });

  const projectColorMap = useMemo(() => {
    const map = new Map<string, string>();
    projects.forEach((p, idx) => {
      map.set(p.id, PROJECT_COLORS[idx % PROJECT_COLORS.length]);
    });
    return map;
  }, [projects]);

  const swimlaneData = useMemo(() => {
    const projectMap = new Map<string, { project: ProjectInfo; tasks: CrossProjectTask[]; milestones: CrossProjectMilestone[] }>();

    const filteredProjects = selectedProjectIds.length > 0
      ? projects.filter(p => selectedProjectIds.includes(p.id))
      : projects;

    filteredProjects.forEach(p => {
      projectMap.set(p.id, { project: p, tasks: [], milestones: [] });
    });

    tasks.forEach(t => {
      const entry = projectMap.get(t.projectId);
      if (entry) entry.tasks.push(t);
    });

    milestones.forEach(m => {
      const entry = projectMap.get(m.projectId);
      if (entry) entry.milestones.push(m);
    });

    return [...projectMap.entries()]
      .filter(([, v]) => v.tasks.length > 0 || v.milestones.length > 0)
      .map(([id, data]) => ({ id, ...data }));
  }, [tasks, milestones, projects, selectedProjectIds]);

  const option: EChartsOption = useMemo(() => {
    if (swimlaneData.length === 0) return {} as EChartsOption;

    const yLabels: string[] = [];
    const seriesData: any[] = [];
    const milestoneData: any[] = [];
    let yIndex = 0;

    const allDates: number[] = [];
    swimlaneData.forEach(lane => {
      lane.tasks.forEach(t => {
        if (t.startDate) allDates.push(dayjs(t.startDate).valueOf());
        if (t.endDate) allDates.push(dayjs(t.endDate).valueOf());
      });
      lane.milestones.forEach(m => {
        if (m.dueDate) allDates.push(dayjs(m.dueDate).valueOf());
      });
    });

    if (allDates.length === 0) return {} as EChartsOption;

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);
    const today = dayjs().startOf('day').valueOf();

    swimlaneData.forEach(lane => {
      const laneLabel = lane.project.name;

      lane.tasks.forEach(t => {
        yLabels.push(t.title);
        const color = colorMode === 'project'
          ? (projectColorMap.get(t.projectId) || '#0891b2')
          : colorMode === 'priority'
            ? (PRIORITY_COLORS[t.priority] || '#0891b2')
            : (STATUS_COLORS[t.status] || '#0891b2');

        seriesData.push({
          value: [
            yIndex,
            dayjs(t.startDate).valueOf(),
            dayjs(t.endDate).valueOf(),
            t.status,
            0,
            t.title,
            dayjs(t.startDate).format('YYYY-MM-DD'),
            dayjs(t.endDate).format('YYYY-MM-DD'),
            null,
            null,
            t.id,
            t.priority,
            t.progress || 0,
            t.assignees?.map(a => a.user.username).join(', ') || '',
            laneLabel,
            color,
          ],
          itemStyle: { color },
        });
        yIndex++;
      });

      lane.milestones.filter(m => m.dueDate).forEach(m => {
        yLabels.push(`🔶 ${m.name}`);
        milestoneData.push({
          value: [
            yIndex,
            dayjs(m.dueDate).valueOf(),
            dayjs(m.dueDate).valueOf(),
            m.status,
            1,
            m.name,
            dayjs(m.dueDate).format('YYYY-MM-DD'),
            dayjs(m.dueDate).format('YYYY-MM-DD'),
            null,
            null,
            m.id,
            '',
            0,
            '',
            laneLabel,
            '#fa8c16',
          ],
        });
        yIndex++;
      });
    });

    const markLines = today >= minDate && today <= maxDate
      ? { data: [{ xAxis: today, label: { formatter: '今天', position: 'start', color: '#ff4d4f', fontSize: 11 } }] }
      : undefined;

    const swimlaneMarks: any[] = [];
    let currentY = 0;
    swimlaneData.forEach(lane => {
      const itemCount = lane.tasks.length + lane.milestones.filter(m => m.dueDate).length;
      if (itemCount > 0) {
        swimlaneMarks.push({
          yAxis: currentY + itemCount - 0.5,
          lineStyle: { color: '#e5e7eb', type: 'dashed' as const, width: 1 },
        });
      }
      currentY += itemCount;
    });

    return {
      ...(chartTheme || {}),
      tooltip: {
        trigger: 'item',
        formatter: (params: any) => {
          const d = params.data?.value || params.data;
          if (!d || !Array.isArray(d)) return '';
          const isMilestone = d[4] === 1;
          if (isMilestone) {
            return `<strong>里程碑: ${d[5] || '—'}</strong><br/>项目: ${d[14] || '—'}<br/>日期: ${d[6] || '—'}`;
          }
          const name = d[5] as string;
          const start = d[6] as string;
          const end = d[7] as string;
          const status = d[3] as string;
          const priority = d[11] as string;
          const progress = d[12] as number;
          const assignees = d[13] as string;
          const projectName = d[14] as string;
          const isOverdue = status !== 'done' && end ? dayjs(end).isBefore(dayjs(), 'day') : false;
          const overdueTag = isOverdue ? '<br/><span style="color:#ff4d4f;font-weight:bold">⚠ 已延期</span>' : '';
          const progressStr = progress > 0 ? `<br/>进度: ${progress}%` : '';
          const assigneeStr = assignees ? `<br/>指派: ${assignees}` : '';
          const duration = start && end ? (dayjs(end).diff(dayjs(start), 'day') + 1) : 0;
          const durationStr = duration > 0 ? ` (${duration}天)` : '';
          return `<strong>${name || '—'}</strong><br/>
                  项目: ${projectName || '—'}<br/>
                  状态: ${STATUS_LABELS[status] || status || '—'}<br/>
                  优先级: ${PRIORITY_CONFIG[priority]?.label || priority || '—'}<br/>
                  起止: ${start || '—'} ~ ${end || '—'}${durationStr}${overdueTag}${progressStr}${assigneeStr}`;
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
                data: [...(markLines.data || []), ...swimlaneMarks],
              }
            : swimlaneMarks.length > 0
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { color: '#e5e7eb', type: 'dashed', width: 1 },
                  data: swimlaneMarks,
                }
              : undefined,
          renderItem: (_params: unknown, api: any) => {
            const categoryIndex = api.value(0) as number;
            const startVal = api.coord([api.value(1), categoryIndex]);
            const endVal = api.coord([api.value(2), categoryIndex]);
            const isMilestone = api.value(4) as boolean;
            const progress = api.value(12) as number;
            const itemColor = api.value(15) as string;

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

            const barHeight = 22;
            const barWidth = Math.max(endVal[0] - startVal[0], 4);
            const children: any[] = [];

            children.push({
              type: 'rect',
              shape: {
                x: startVal[0],
                y: startVal[1] - barHeight / 2,
                width: barWidth,
                height: barHeight,
              },
              style: {
                fill: itemColor,
                opacity: 0.2,
                borderRadius: 4,
              },
            });

            if (progress > 0 && progress < 100) {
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
                  fill: itemColor,
                  opacity: 0.7,
                  borderRadius: 4,
                },
              });
            } else if (progress >= 100) {
              children.push({
                type: 'rect',
                shape: {
                  x: startVal[0],
                  y: startVal[1] - barHeight / 2,
                  width: barWidth,
                  height: barHeight,
                },
                style: {
                  fill: itemColor,
                  opacity: 0.85,
                  borderRadius: 4,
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
          data: [...seriesData.map(d => d.value), ...milestoneData.map(d => d.value)],
        },
      ],
    };
  }, [swimlaneData, colorMode, projectColorMap, chartTheme]);

  const isLoading = projectsLoading || tasksLoading || milestonesLoading;

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (projects.length === 0) {
    return <Empty description="暂无可访问的项目" />;
  }

  const totalItems = swimlaneData.reduce((sum, lane) => {
    return sum + lane.tasks.length + lane.milestones.filter(m => m.dueDate).length;
  }, 0);

  if (totalItems === 0) {
    return <Empty description="暂无带日期的任务和里程碑数据" />;
  }

  const colorLegend = colorMode === 'status'
    ? Object.entries(STATUS_COLORS).map(([key, color]) => (
        <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
          {STATUS_LABELS[key] || key}
        </span>
      ))
    : colorMode === 'priority'
      ? Object.entries(PRIORITY_COLORS).map(([key, color]) => (
          <span key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
            {PRIORITY_CONFIG[key]?.label || key}
          </span>
        ))
      : projects.filter(p => selectedProjectIds.length === 0 || selectedProjectIds.includes(p.id)).map((p, idx) => (
          <span key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, backgroundColor: PROJECT_COLORS[idx % PROJECT_COLORS.length] }} />
            {p.name}
          </span>
        ));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Space size={12} wrap>
          <Select
            mode="multiple"
            allowClear
            placeholder="筛选项目"
            style={{ minWidth: 200 }}
            size="small"
            value={selectedProjectIds}
            onChange={setSelectedProjectIds}
            options={projects.map(p => ({ label: p.name, value: p.id }))}
            maxTagCount="responsive"
          />
          <Select
            size="small"
            value={colorMode}
            onChange={v => setColorMode(v as typeof colorMode)}
            style={{ width: 130 }}
            options={[
              { value: 'project', label: '按项目' },
              { value: 'status', label: '按状态' },
              { value: 'priority', label: '按优先级' },
            ]}
          />
        </Space>
      </div>

      <LazyChart
        option={option}
        style={{ height: Math.max(400, totalItems * 40 + 100) }}
        notMerge
        lazyUpdate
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
          <span style={{ display: 'inline-block', width: 16, height: 0, borderTop: '2px dashed #ff4d4f' }} />
          今天
        </span>
      </div>
    </div>
  );
};

export default CrossProjectGantt;
