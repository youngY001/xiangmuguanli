import { useMemo, useCallback, useState, useEffect, useRef, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Card, Select, Spin, Empty, Typography, Tag, Space, Button,
  Segmented, Statistic, Row, Col, Checkbox, Divider, App, Skeleton,
} from 'antd';
import {
  FlagOutlined, RocketOutlined, CalendarOutlined, ThunderboltOutlined,
  DownloadOutlined, FilterOutlined, ReloadOutlined, BulbOutlined,
  PieChartOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import useThemeStore from '@/stores/themeStore';

const { Title, Text } = Typography;

// ============ 类型定义 ============

interface Epic {
  id: string;
  title: string;
  description: string | null;
  color: string | null;
  status: string;
  projectId: string;
  startDate: string | null;
  endDate: string | null;
  requirementCount: number;
  totalTasks?: number;
  doneTasks?: number;
  completionRate?: number;
  totalStoryPoints?: number;
  createdAt: string;
}

interface Milestone {
  id: string;
  name: string;
  dueDate: string | null;
  status: string;
  projectId: string;
  isOverdue?: boolean;
  progress?: number;
  taskStats?: { total: number; completed: number };
}

interface Sprint {
  id: string;
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  projectId: string;
}

interface ProjectSimple {
  id: string;
  name: string;
}

interface TimelineItem {
  name: string;
  start: string;
  end: string;
  color: string;
  status: string;
  type: 'epic' | 'milestone' | 'sprint';
  description?: string;
  requirementCount?: number;
  completionRate?: number;
  totalTasks?: number;
  doneTasks?: number;
  isOverdue?: boolean;
}

type ViewMode = 'timeline' | 'grid';
type TimeScale = 'week' | 'month' | 'quarter';

// ============ 常量 ============
const EPIC_COLORS = ['#0891b2', '#52c41a', '#9333ea', '#fa8c16', '#eb2f96', '#13c2c2', '#f5222d', '#2f54eb'];
const SPRINT_COLORS = ['#69b1ff', '#91caff', '#bae0ff', '#d6e4ff'];

const STATUS_LABELS: Record<string, string> = {
  active: '进行中',
  completed: '已完成',
  planning: '规划中',
  archived: '已归档',
  pending: '待开始',
  in_progress: '进行中',
  past: '已过期',
};

const STATUS_COLORS: Record<string, string> = {
  active: '#0891b2',
  completed: '#52c41a',
  planning: '#fa8c16',
  archived: '#8c8c8c',
  pending: '#d9d9d9',
  in_progress: '#0891b2',
  past: '#ff4d4f',
};

const DEFAULT_TIME_RANGE_DAYS = 14;

// ============ 数字滚动动画组件 (React Bits NumberTicker 风格) ============

const CountUp: FC<{ target: number; suffix?: string }> = ({ target, suffix = '' }) => {
  const [current, setCurrent] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const duration = 800; // ms
    const startTime = performance.now();
    const startVal = current;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutExpo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const val = Math.round(startVal + (target - startVal) * eased);
      setCurrent(val);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return <span>{current}{suffix}</span>;
};

// ============ 主组件 ============

const RoadmapView: FC = () => {
  const { message } = App.useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const currentTheme = useThemeStore((s) => s.theme);
  const isDark = currentTheme === 'dark';

  // 本地状态
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');
  const [timeScale, setTimeScale] = useState<TimeScale>('month');
  const [showEpics, setShowEpics] = useState(true);
  const [showMilestones, setShowMilestones] = useState(true);
  const [showSprints, setShowSprints] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [chartKey, setChartKey] = useState(0);

  // auto-animate: 零配置列表过渡动画
  const [statsParent] = useAutoAnimate({ duration: 250, easing: 'ease-in-out' });
  const [gridParent] = useAutoAnimate({ duration: 300, easing: 'ease-in-out' });
  const [legendParent] = useAutoAnimate({ duration: 200 });

  // ============ 数据查询 ============

  const { data: projects, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
      return (res.data.data || []) as ProjectSimple[];
    },
  });

  const { data: epics = [], isLoading: epicLoading } = useQuery({
    queryKey: ['roadmap-epics', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Epic[]>>(`/api/projects/${selectedProjectId}/epics`);
      return (res.data.data || []) as Epic[];
    },
    enabled: !!selectedProjectId,
  });

  const { data: milestones = [], isLoading: mlLoading } = useQuery({
    queryKey: ['roadmap-milestones', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Milestone[]>>(`/api/projects/${selectedProjectId}/milestones`);
      return ((res.data.data || []) as Milestone[]).filter((m) => m.dueDate);
    },
    enabled: !!selectedProjectId,
  });

  const { data: sprints = [], isLoading: sprintLoading } = useQuery({
    queryKey: ['roadmap-sprints', selectedProjectId],
    queryFn: async () => {
      if (!selectedProjectId) return [];
      const res = await api.get<ApiResponse<Sprint[]>>(`/api/projects/${selectedProjectId}/sprints`);
      return (res.data.data || []) as Sprint[];
    },
    enabled: !!selectedProjectId,
  });

  const isLoading = epicLoading || mlLoading || sprintLoading;

  // ============ 辅助函数 ============

  const getEpicTimeRange = useCallback((epic: Epic) => {
    const start = epic.startDate
      ? dayjs(epic.startDate).format('YYYY-MM-DD')
      : dayjs(epic.createdAt).format('YYYY-MM-DD');
    const end = epic.endDate
      ? dayjs(epic.endDate).format('YYYY-MM-DD')
      : dayjs(start).add(DEFAULT_TIME_RANGE_DAYS, 'day').format('YYYY-MM-DD');
    return { start, end };
  }, []);

  const getSprintTimeRange = useCallback((sprint: Sprint) => {
    const start = sprint.startDate || dayjs().format('YYYY-MM-DD');
    const end = sprint.endDate || dayjs(start).add(DEFAULT_TIME_RANGE_DAYS, 'day').format('YYYY-MM-DD');
    return { start: dayjs(start).format('YYYY-MM-DD'), end: dayjs(end).format('YYYY-MM-DD') };
  }, []);

  // ============ 构建时间线数据 ============

  const allItems = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [];

    if (showEpics) {
      for (const [i, e] of epics.entries()) {
        const { start, end } = getEpicTimeRange(e);
        items.push({
          name: e.title,
          start,
          end,
          color: e.color || EPIC_COLORS[i % EPIC_COLORS.length],
          status: e.status,
          type: 'epic',
          description: e.description || undefined,
          requirementCount: e.requirementCount,
          completionRate: e.completionRate ?? 0,
          totalTasks: e.totalTasks,
          doneTasks: e.doneTasks,
        });
      }
    }

    if (showMilestones) {
      for (const m of milestones) {
        const formattedDate = dayjs(m.dueDate!).format('YYYY-MM-DD');
        items.push({
          name: m.name,
          start: formattedDate,
          end: formattedDate,
          color: m.status === 'completed' ? '#52c41a'
            : m.isOverdue ? '#ff4d4f'
            : '#fa8c16',
          status: m.status === 'completed' ? 'completed'
            : m.isOverdue ? 'past'
            : m.status,
          type: 'milestone',
          isOverdue: m.isOverdue,
        });
      }
    }

    if (showSprints) {
      for (const [i, s] of sprints.entries()) {
        const { start, end } = getSprintTimeRange(s);
        if (s.startDate || s.endDate) {
          items.push({
            name: `Sprint: ${s.name}`,
            start,
            end,
            color: SPRINT_COLORS[i % SPRINT_COLORS.length],
            status: s.status,
            type: 'sprint',
            description: s.goal || undefined,
          });
        }
      }
    }

    return items;
  }, [epics, milestones, sprints, showEpics, showMilestones, showSprints, getEpicTimeRange, getSprintTimeRange]);

  const filteredItems = useMemo(() => {
    if (statusFilter.length === 0) return allItems;
    return allItems.filter((item) => statusFilter.includes(item.status));
  }, [allItems, statusFilter]);

  // ============ 统计计算 ============

  const stats = useMemo(() => {
    const totalEpics = epics.length;
    const activeEpics = epics.filter((e) => e.status === 'active').length;
    const completedEpics = epics.filter((e) => e.status === 'completed').length;
    const overdueMilestones = milestones.filter((m) => m.isOverdue).length;
    const totalMilestones = milestones.length;
    const totalSprints = sprints.length;
    const activeSprints = sprints.filter((s) => s.status === 'active').length;

    const avgCompletion = totalEpics > 0
      ? Math.round(epics.reduce((sum, e) => sum + (e.completionRate ?? 0), 0) / totalEpics)
      : 0;

    return {
      totalEpics, activeEpics, completedEpics,
      overdueMilestones, totalMilestones,
      totalSprints, activeSprints, avgCompletion,
    };
  }, [epics, milestones, sprints]);

  // ============ ECharts 配置 ============

  const option = useMemo((): EChartsOption => {
    if (filteredItems.length === 0) return {};

    const now = dayjs();
    const allDates: number[] = filteredItems.flatMap((item) => [
      dayjs(item.start).valueOf(),
      dayjs(item.end).valueOf(),
    ]);

    if (allDates.length === 0) return {};

    const minDate = Math.min(...allDates);
    const maxDate = Math.max(...allDates);

    // 根据时间粒度调整时间范围
    const rangeMap: Record<TimeScale, number> = { week: 30, month: 90, quarter: 180 };
    const paddingDays = rangeMap[timeScale] || 30;

    // 标签格式映射
    const labelFormatMap: Record<TimeScale, string> = {
      week: '{MM}-{dd}',
      month: '{MM}-{dd}',
      quarter: '{yyyy}-{MM}',
    };

    const textColor = isDark ? 'rgba(255,255,255,0.65)' : '#595959';
    const splitLineColor = isDark ? '#303030' : '#f0f0f0';

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: isDark ? '#1f1f1f' : '#fff',
        borderColor: isDark ? '#303030' : '#e8e8e8',
        textStyle: { color: isDark ? 'rgba(255,255,255,0.85)' : '#262626' },
        formatter: (params: unknown) => {
          // ECharts 自定义系列的 params.data 是原始数组，按索引用
          // 索引定义见下方 data 数组: [idx, start, end, type, color, status, completionRate, name, description, requirementCount, totalTasks, doneTasks, type, isOverdue]
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const d = (params as any).data as unknown[];
          if (!d || !Array.isArray(d)) return '';
          const itemType = d[3] as string;
          const color = d[4] as string;
          const status = d[5] as string;
          const completionRate = d[6] as number;
          const name = d[7] as string;
          const description = d[8] as string | null;
          const requirementCount = d[9] as number;
          const totalTasks = d[10] as number;
          const doneTasks = d[11] as number;
          const isOverdue = d[13] as boolean | undefined;
          const startTs = d[1] as number;
          const endTs = d[2] as number;

          if (itemType === 'milestone') {
            const dateStr = dayjs(startTs).format('YYYY-MM-DD');
            const statusLabel = STATUS_LABELS[status] || status;
            const overdue = isOverdue ? '<br/><span style="color:#ff4d4f">⚠ 已过期</span>' : '';
            return `<strong>里程碑: ${name}</strong><br/>日期: ${dateStr}<br/>状态: <span style="color:${color}">${statusLabel}</span>${overdue}`;
          }
          if (itemType === 'sprint') {
            const startStr = dayjs(startTs).format('YYYY-MM-DD');
            const endStr = dayjs(endTs).format('YYYY-MM-DD');
            return `<strong>Sprint: ${name}</strong><br/>周期: ${startStr} ~ ${endStr}<br/>状态: ${STATUS_LABELS[status] || status}${description ? `<br/>目标: ${description}` : ''}`;
          }
          const startStr = dayjs(startTs).format('YYYY-MM-DD');
          const endStr = dayjs(endTs).format('YYYY-MM-DD');
          const completion = completionRate != null ? `<br/>完成率: ${completionRate}%` : '';
          const tasks = totalTasks != null ? `<br/>任务: ${doneTasks}/${totalTasks}` : '';
          const reqs = requirementCount != null ? `<br/>需求数: ${requirementCount}` : '';
          return `<strong>Epic: ${name}</strong><br/>周期: ${startStr} ~ ${endStr}<br/>状态: <span style="color:${color}">${STATUS_LABELS[status] || status}</span>${completion}${tasks}${reqs}${description ? `<br/>描述: ${description.substring(0, 80)}...` : ''}`;
        },
      },
      grid: { left: 200, right: 60, top: 30, bottom: 60 },
      dataZoom: [
        { type: 'slider', xAxisIndex: 0, bottom: 15, height: 28, start: 0, end: 100,
          borderColor: isDark ? '#434343' : '#d9d9d9',
          backgroundColor: isDark ? '#1f1f1f' : '#fafafa',
          dataBackground: {
            lineStyle: { color: isDark ? '#434343' : '#d9d9d9' },
            areaStyle: { color: isDark ? '#303030' : '#e8e8e8' },
          },
          selectedDataBackground: {
            lineStyle: { color: '#0891b2' },
            areaStyle: { color: 'rgba(8, 145, 178, 0.2)' },
          },
          handleStyle: { color: isDark ? '#434343' : '#fff', borderColor: '#0891b2' },
          textStyle: { color: textColor },
        },
        { type: 'inside', xAxisIndex: 0 },
      ],
      xAxis: {
        type: 'time',
        min: Math.min(minDate, now.subtract(paddingDays, 'day').valueOf()),
        max: Math.max(maxDate, now.add(paddingDays, 'day').valueOf()),
        axisLabel: {
          formatter: labelFormatMap[timeScale],
          fontSize: 11,
          color: textColor,
        },
        axisLine: { lineStyle: { color: isDark ? '#434343' : '#d9d9d9' } },
        splitLine: { show: true, lineStyle: { color: splitLineColor, type: 'dashed' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: filteredItems.map((item) => {
          if (item.type === 'milestone') return `{milestone|} ${item.name}`;
          if (item.type === 'sprint') return `{sprint|} ${item.name}`;
          return item.name;
        }),
        inverse: true,
        axisLabel: {
          width: 180,
          overflow: 'truncate',
          fontSize: 12,
          color: textColor,
          rich: {
            milestone: {
              backgroundColor: '#fff7e6',
              color: '#fa8c16',
              borderRadius: 3,
              padding: [1, 4],
              fontSize: 10,
              align: 'center',
            },
            sprint: {
              backgroundColor: 'var(--color-bg-blue)',
              color: '#1890ff',
              borderRadius: 3,
              padding: [1, 4],
              fontSize: 10,
              align: 'center',
            },
          },
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [{
        type: 'custom',
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#ff4d4f', type: 'dashed', width: 2, opacity: 0.7 },
          label: {
            formatter: '今天',
            position: 'start',
            color: '#ff4d4f',
            fontSize: 11,
          },
          data: [{ xAxis: now.valueOf() }],
        },
        renderItem: (_params: unknown, api: unknown) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const a = api as any;
          const categoryIndex = a.value(0) as number;
          const startVal = a.coord([a.value(1), categoryIndex]) as [number, number];
          const endVal = a.coord([a.value(2), categoryIndex]) as [number, number];
          const itemType = a.value(3) as string;
          const color = a.value(4) as string;
          const status = a.value(5) as string;
          const completionRate = (a.value(6) as number) || 0;

          // 里程碑：菱形标记
          if (itemType === 'milestone') {
            const size = 9;
            const cx = startVal[0];
            const cy = startVal[1];
            const strokeColor = status === 'past' ? '#ff4d4f' : color;
            return {
              type: 'group',
              children: [
                {
                  type: 'polygon',
                  shape: {
                    points: [
                      [cx, cy - size],
                      [cx + size * 0.75, cy],
                      [cx, cy + size],
                      [cx - size * 0.75, cy],
                    ],
                  },
                  style: { fill: color, stroke: strokeColor, lineWidth: 1.5 },
                },
              ],
            };
          }

          // Sprint：半透明背景条
          if (itemType === 'sprint') {
            const barWidth = Math.max(endVal[0] - startVal[0], 4);
            const barHeight = 16;
            return {
              type: 'group',
              children: [
                {
                  type: 'rect',
                  shape: {
                    x: startVal[0],
                    y: startVal[1] - barHeight / 2,
                    width: barWidth,
                    height: barHeight,
                    r: [3, 3, 3, 3],
                  },
                  style: { fill: color, opacity: 0.25 },
                },
                {
                  type: 'rect',
                  shape: {
                    x: startVal[0],
                    y: startVal[1] - barHeight / 2,
                    width: barWidth,
                    height: 2,
                  },
                  style: { fill: color, opacity: 0.8 },
                },
              ],
            };
          }

          // Epic：圆角矩形 + 进度条
          const barHeight = 26;
          const barWidth = Math.max(endVal[0] - startVal[0], 4);
          const opacity = status === 'completed' ? 0.7 : status === 'planning' ? 0.5 : status === 'archived' ? 0.35 : 0.95;

          const children: Array<Record<string, unknown>> = [
            {
              type: 'rect',
              shape: {
                x: startVal[0],
                y: startVal[1] - barHeight / 2,
                width: barWidth,
                height: barHeight,
                r: [6, 6, 6, 6],
              },
              style: { fill: color, opacity },
            },
          ];

          // 进度条
          if (completionRate > 0 && completionRate <= 100 && barWidth > 20) {
            const progressWidth = (barWidth * completionRate) / 100;
            children.push({
              type: 'rect',
              shape: {
                x: startVal[0],
                y: startVal[1] + barHeight / 2 - 4,
                width: progressWidth,
                height: 4,
                r: [2, 2, 2, 2],
              },
              style: { fill: 'rgba(255,255,255,0.7)' },
            });
          }

          // 文字标签（仅宽度足够时显示）
          if (barWidth > 60) {
            children.push({
              type: 'text',
              style: {
                text: completionRate > 0 ? `${completionRate}%` : '',
                x: startVal[0] + 8,
                y: startVal[1],
                fill: '#fff',
                font: 'bold 10px sans-serif',
                textVerticalAlign: 'middle',
              },
            });
          }

          return { type: 'group', children };
        },
        encode: { x: [1, 2], y: 0 },
        data: filteredItems.map((item, idx) => [
          idx,
          dayjs(item.start).valueOf(),
          dayjs(item.end).valueOf(),
          item.type,
          item.color,
          item.status,
          item.completionRate ?? 0,
          item.name,
          item.description,
          item.requirementCount,
          item.totalTasks,
          item.doneTasks,
          item.type,
          item.isOverdue,
        ]),
      }],
    };
  }, [filteredItems, timeScale, isDark]);

  // ============ 导出图片 ============

  const handleExportImage = useCallback(() => {
    const chartDom = document.querySelector('.roadmap-chart-container canvas') as HTMLCanvasElement;
    if (!chartDom) {
      message.warning('图表尚未渲染，请稍后再试');
      return;
    }
    try {
      const url = chartDom.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `路线图_${dayjs().format('YYYY-MM-DD')}.png`;
      link.href = url;
      link.click();
      message.success('导出成功');
    } catch {
      message.error('导出失败');
    }
  }, []);

  // ============ 可用的状态选项 ============

  const availableStatuses = useMemo(() => {
    const statusSet = new Set<string>();
    allItems.forEach((item) => statusSet.add(item.status));
    return Array.from(statusSet);
  }, [allItems]);

  // ============ 项目选择器（未选择项目时） ============

  if (!selectedProjectId) {
    return (
      <div className="roadmap-page">
        <div className="roadmap-header">
          <Space align="center">
            <RocketOutlined className="roadmap-header-icon" />
            <Title level={3} style={{ margin: 0 }}>路线图</Title>
          </Space>
        </div>
        <Card className="roadmap-empty-card">
          {projectsLoading ? (
            <Skeleton active paragraph={{ rows: 4 }} />
          ) : (
            <Empty
              image={<RocketOutlined style={{ fontSize: 64, color: '#d9d9d9' }} />}
              description={
                <div>
                  <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
                    选择一个项目，查看其完整的路线图规划
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    路线图将展示 Epic、里程碑和 Sprint 的时间线概览
                  </Text>
                </div>
              }
            >
              <Select
                showSearch
                placeholder="搜索并选择项目..."
                style={{ width: 320, marginTop: 16 }}
                size="large"
                filterOption={(input, option) =>
                  (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
                }
                options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
                onChange={(value) => setSearchParams({ projectId: value })}
              />
            </Empty>
          )}
        </Card>
      </div>
    );
  }

  // ============ 主渲染 ============

  const selectedProject = projects?.find((p) => p.id === selectedProjectId);

  return (
    <div className="roadmap-page">
      {/* 页面头部 */}
      <div className="roadmap-header">
        <Space align="center" wrap>
          <RocketOutlined className="roadmap-header-icon" />
          <Title level={3} style={{ margin: 0 }}>路线图</Title>
          {selectedProject && (
            <Tag color="purple" style={{ fontSize: 13, padding: '2px 10px' }}>
              {selectedProject.name}
            </Tag>
          )}
        </Space>

        <Space wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => setChartKey((k) => k + 1)}
            size="small"
          >
            刷新
          </Button>
          <Button
            type="primary"
            ghost
            icon={<DownloadOutlined />}
            onClick={handleExportImage}
            size="small"
          >
            导出图片
          </Button>
          <Select
            value={selectedProjectId}
            showSearch
            style={{ width: 180 }}
            size="small"
            placeholder="切换项目"
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={(value) => setSearchParams({ projectId: value })}
          />
        </Space>
      </div>

      {/* 统计卡片 */}
      {!isLoading && (
        <Row gutter={[16, 16]} className="roadmap-stats-row" ref={statsParent}>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-epic">
              <Statistic
                title="Epic 总数"
                value={stats.totalEpics}
                prefix={<BulbOutlined />}
                formatter={() => <CountUp target={stats.totalEpics} />}
                styles={{ content: { color: '#9333ea', fontSize: 24 } }}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                进行中 {stats.activeEpics} · 已完成 {stats.completedEpics}
              </Text>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-milestone">
              <Statistic
                title="里程碑"
                value={stats.totalMilestones}
                prefix={<FlagOutlined />}
                formatter={() => <CountUp target={stats.totalMilestones} />}
                styles={{ content: { color: '#fa8c16', fontSize: 24 } }}
              />
              {stats.overdueMilestones > 0 && (
                <Text type="danger" style={{ fontSize: 12 }}>
                  已过期 {stats.overdueMilestones} 个
                </Text>
              )}
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-sprint">
              <Statistic
                title="Sprint"
                value={stats.totalSprints}
                prefix={<ThunderboltOutlined />}
                formatter={() => <CountUp target={stats.totalSprints} />}
                styles={{ content: { color: '#1890ff', fontSize: 24 } }}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                活跃 {stats.activeSprints} 个
              </Text>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-progress">
              <Statistic
                title="平均完成率"
                value={stats.avgCompletion}
                prefix={<PieChartOutlined />}
                formatter={() => <CountUp target={stats.avgCompletion} suffix="%" />}
                styles={{ content: { color: '#52c41a', fontSize: 24 } }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-total">
              <Statistic
                title="时间线项"
                value={allItems.length}
                prefix={<CalendarOutlined />}
                formatter={() => <CountUp target={allItems.length} />}
                styles={{ content: { color: '#13c2c2', fontSize: 24 } }}
              />
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card size="small" className="stat-card stat-card-filtered">
              <Statistic
                title="当前显示"
                value={filteredItems.length}
                prefix={<FilterOutlined />}
                formatter={() => <CountUp target={filteredItems.length} />}
                styles={{ content: { color: isDark ? '#bbb' : '#595959', fontSize: 24 } }}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* 工具栏 */}
      <Card className="roadmap-toolbar" size="small">
        <div className="toolbar-content">
          <Space wrap size={[16, 8]}>
            <Space size={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>视图:</Text>
              <Segmented
                size="small"
                value={viewMode}
                onChange={(val) => setViewMode(val as ViewMode)}
                options={[
                  { label: '时间线', value: 'timeline', icon: <CalendarOutlined /> },
                  { label: '网格', value: 'grid', icon: <PieChartOutlined /> },
                ]}
              />
            </Space>

            <Divider orientation="vertical" />

            <Space size={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>粒度:</Text>
              <Segmented
                size="small"
                value={timeScale}
                onChange={(val) => setTimeScale(val as TimeScale)}
                options={[
                  { label: '周', value: 'week' },
                  { label: '月', value: 'month' },
                  { label: '季', value: 'quarter' },
                ]}
              />
            </Space>

            <Divider orientation="vertical" />

            <Space size={4}>
              <Text type="secondary" style={{ fontSize: 12 }}>显示:</Text>
              <Checkbox checked={showEpics} onChange={(e) => setShowEpics(e.target.checked)}>
                <Tag color="purple" style={{ marginRight: 0 }}>Epic</Tag>
              </Checkbox>
              <Checkbox checked={showMilestones} onChange={(e) => setShowMilestones(e.target.checked)}>
                <Tag color="orange" style={{ marginRight: 0 }}>里程碑</Tag>
              </Checkbox>
              <Checkbox checked={showSprints} onChange={(e) => setShowSprints(e.target.checked)}>
                <Tag color="blue" style={{ marginRight: 0 }}>Sprint</Tag>
              </Checkbox>
            </Space>

            {availableStatuses.length > 0 && (
              <>
                <Divider orientation="vertical" />
                <Space size={4}>
                  <Text type="secondary" style={{ fontSize: 12 }}>状态:</Text>
                  <Select
                    mode="multiple"
                    size="small"
                    placeholder="全部状态"
                    style={{ minWidth: 130, maxWidth: 260 }}
                    value={statusFilter}
                    onChange={setStatusFilter}
                    maxTagCount={2}
                    options={availableStatuses.map((s) => ({
                      value: s,
                      label: (
                        <Space size={4}>
                          <span style={{
                            display: 'inline-block',
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: STATUS_COLORS[s] || '#8c8c8c',
                          }} />
                          {STATUS_LABELS[s] || s}
                        </Space>
                      ),
                    }))}
                    allowClear
                  />
                </Space>
              </>
            )}
          </Space>

          <Space>
            <Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
              共 {filteredItems.length} 项
              {statusFilter.length > 0 && ' (已筛选)'}
            </Text>
          </Space>
        </div>
      </Card>

      {/* 图例（时间线视图） */}
      {viewMode === 'timeline' && filteredItems.length > 0 && (
        <div className="roadmap-legend" ref={legendParent}>
          <Space size={[12, 4]} wrap>
            <Space size={4}>
              <span className="legend-dot epic-dot" />
              <Text style={{ fontSize: 12 }}>Epic</Text>
            </Space>
            <Space size={4}>
              <span className="legend-diamond milestone-diamond" />
              <Text style={{ fontSize: 12 }}>里程碑</Text>
            </Space>
            <Space size={4}>
              <span className="legend-line sprint-line" />
              <Text style={{ fontSize: 12 }}>Sprint</Text>
            </Space>
            <Divider orientation="vertical" />
            {Object.entries(STATUS_COLORS).slice(0, 5).map(([key, color]) => (
              <Space key={key} size={4}>
                <span className="legend-dot" style={{ background: color }} />
                <Text style={{ fontSize: 12 }}>{STATUS_LABELS[key] || key}</Text>
              </Space>
            ))}
            <Divider orientation="vertical" />
            <Space size={4}>
              <span className="legend-today" />
              <Text style={{ fontSize: 12, color: '#ff4d4f' }}>今天</Text>
            </Space>
          </Space>
        </div>
      )}

      {/* 主内容区 */}
      <Card className="roadmap-chart-card">
        <Spin spinning={isLoading}>
          {isLoading ? (
            <div className="roadmap-skeleton">
              <Skeleton active paragraph={{ rows: 8 }} />
            </div>
          ) : filteredItems.length === 0 ? (
            <Empty
              image={<CalendarOutlined style={{ fontSize: 64, color: '#d9d9d9' }} />}
              description={
                allItems.length === 0
                  ? '当前项目暂无 Epic、里程碑或 Sprint 数据'
                  : '当前筛选条件下无匹配项，请调整筛选条件'
              }
            >
              {allItems.length === 0 ? (
                <Space style={{ flexDirection: 'column', alignItems: 'center' }}>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    请先在 <Text code>Epic 管理</Text>、<Text code>里程碑</Text> 或 <Text code>Sprint</Text> 中添加数据
                  </Text>
                </Space>
              ) : (
                <Button onClick={() => { setStatusFilter([]); setShowEpics(true); setShowMilestones(true); setShowSprints(true); }}>
                  重置筛选
                </Button>
              )}
            </Empty>
          ) : viewMode === 'timeline' ? (
            <div className="roadmap-chart-container">
              <LazyChart
                key={chartKey}
                option={option}
                style={{
                  height: Math.max(400, filteredItems.length * 48 + 160),
                  minHeight: 400,
                }}
                notMerge
                lazyUpdate
                opts={{ renderer: 'canvas' }}
                theme={isDark ? 'dark' : undefined}
              />
            </div>
          ) : (
            <div className="roadmap-grid-view" ref={gridParent}>
              <Row gutter={[16, 16]}>
                {filteredItems.map((item, i) => {
                  const typeLabel = item.type === 'epic' ? 'Epic' : item.type === 'milestone' ? '里程碑' : 'Sprint';
                  const typeIcon = item.type === 'epic'
                    ? <BulbOutlined style={{ color: item.color }} />
                    : item.type === 'milestone'
                      ? <FlagOutlined style={{ color: item.color }} />
                      : <ThunderboltOutlined style={{ color: item.color }} />;
                  const durationDays = dayjs(item.end).diff(dayjs(item.start), 'day');

                  return (
                    <Col xs={24} sm={12} md={8} lg={6} key={`${item.type}-${i}`}>
                      <Card
                        size="small"
                        hoverable
                        className="grid-item-card"
                        style={{ borderLeft: `4px solid ${item.color}` }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Space size={6} align="center">
                              {typeIcon}
                              <Text strong ellipsis style={{ maxWidth: 140, fontSize: 14 }}>{item.name}</Text>
                            </Space>
                            <Tag
                              color={item.type === 'epic' ? 'purple' : item.type === 'milestone' ? 'orange' : 'blue'}
                              style={{ margin: 0, fontSize: 11 }}
                            >
                              {typeLabel}
                            </Tag>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ClockCircleOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
                            <Text type="secondary" style={{ fontSize: 12 }}>
                              {dayjs(item.start).format('MM-DD')}
                              {item.start !== item.end && ` ~ ${dayjs(item.end).format('MM-DD')}`}
                            </Text>
                            {durationDays > 0 && (
                              <Text type="secondary" style={{ fontSize: 11, marginLeft: 'auto' }}>
                                {durationDays}天
                              </Text>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Tag
                              color={STATUS_COLORS[item.status] || '#8c8c8c'}
                              style={{ margin: 0 }}
                            >
                              {STATUS_LABELS[item.status] || item.status}
                            </Tag>
                            {item.isOverdue && (
                              <Tag color="error" style={{ margin: 0, fontSize: 11 }}>已过期</Tag>
                            )}
                          </div>

                          {item.completionRate != null && item.completionRate > 0 && (
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <Text type="secondary" style={{ fontSize: 11 }}>完成进度</Text>
                                <Text strong style={{ fontSize: 11, color: item.color }}>{item.completionRate}%</Text>
                              </div>
                              <div className="grid-progress-bar">
                                <div
                                  className="grid-progress-fill"
                                  style={{ width: `${item.completionRate}%`, background: item.color }}
                                />
                              </div>
                            </div>
                          )}

                          {item.totalTasks != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                任务: {item.doneTasks}/{item.totalTasks}
                              </Text>
                              {item.requirementCount != null && (
                                <Text type="secondary" style={{ fontSize: 11 }}>
                                  需求: {item.requirementCount}
                                </Text>
                              )}
                            </div>
                          )}

                          {item.description && (
                            <Text
                              type="secondary"
                              ellipsis={{ tooltip: item.description }}
                              style={{ fontSize: 12, lineHeight: 1.5 }}
                            >
                              {item.description}
                            </Text>
                          )}
                        </div>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            </div>
          )}
        </Spin>
      </Card>
    </div>
  );
};

export default RoadmapView;