import React, { useState, useEffect, useCallback, type FC } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Row,
  Col,
  Card,
  Statistic,
  Table,
  Typography,
  Spin,
  Empty,
  Timeline,
  Tag,
  Button,
  Space,
  Dropdown,
  Progress,
  Select,
  Tooltip,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { MenuProps } from 'antd';
import {
  EditOutlined,
  CloseOutlined,
  PlusOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  SaveOutlined,
  HolderOutlined,
  CalendarOutlined,
  WarningOutlined,
  ThunderboltOutlined,
  DashboardOutlined,
  FireOutlined,
  FileProtectOutlined,
  TeamOutlined,
  ApartmentOutlined,
} from '@ant-design/icons';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';

const { Title, Text } = Typography;

// ============ 类型定义 ============

interface WidgetConfig {
  widgetKey: string;
  position: number;
  width?: 'half' | 'full';
  config?: Record<string, unknown>;
}

interface WidgetMeta {
  widgetKey: string;
  label: string;
  icon: React.ReactNode;
  description: string;
  requiresProject: boolean;
  defaultWidth: 'half' | 'full';
}

interface DashboardOverview {
  myTaskCount: number;
  completedCount: number;
  inProgressCount: number;
  delayedCount: number;
  statusDistribution: Array<{ name: string; value: number }>;
  dailyCompletionTrend: Array<{ date: string; count: number }>;
  delayedTasks: Array<{
    id: string;
    title: string;
    projectName: string;
    endDate: string;
    status: string;
  }>;
  milestones: Array<{
    id: string;
    title: string;
    date: string;
    projectName: string;
    completed: boolean;
  }>;
}

interface VelocityData {
  sprints: Array<{
    id: string;
    name: string;
    totalStoryPoints: number;
    completedStoryPoints: number;
    totalTasks: number;
    completedTasks: number;
    startDate: string;
    endDate: string;
    velocityUnit: number;
  }>;
  averageVelocity: number;
  trend: 'up' | 'down' | 'stable';
  unit: 'storyPoints' | 'tasks';
}

interface SprintBurndown {
  id: string;
  name: string;
  status: string;
  burndownData: Array<{ date: string; remaining: number; ideal: number }>;
  hasStoryPoints: boolean;
}

interface ProjectDashboard {
  name: string;
  status: string;
  taskCount: number;
  completedTaskCount: number;
  delayedTaskCount: number;
  progress: number;
  inProgressCount: number;
  taskStatusDistribution: Array<{ status: string; count: number }>;
}

interface ProjectItem {
  id: string;
  name: string;
  status: string;
}

interface TimeSummaryData {
  totalHours: number;
  weeklyHours: Array<{ date: string; hours: number }>;
}

interface ActivityEntry {
  id: string;
  action: string;
  entityType: string;
  entityName: string;
  projectName?: string;
  userName?: string;
  createdAt: string;
}

interface UpcomingTask {
  id: string;
  title: string;
  projectName: string;
  endDate: string;
  assigneeName: string;
  daysLeft: number;
}

interface ProjectHealthItem {
  projectName: string;
  progress: number;
  taskCount: number;
  completedCount: number;
  delayedCount: number;
  status: string;
}

// ============ 常量 ============

const AVAILABLE_WIDGETS: WidgetMeta[] = [
  { widgetKey: 'project_stats', label: '任务统计卡片', icon: <DashboardOutlined />, description: '任务总数/已完成/进行中/延期', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'task_status_chart', label: '任务状态饼图', icon: <ApartmentOutlined />, description: '任务在各状态的分布', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'daily_trend', label: '每日完成趋势', icon: <ThunderboltOutlined />, description: '近14天完成任务趋势', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'delayed_tasks', label: '延期任务列表', icon: <WarningOutlined />, description: '列出所有延期未完成的任务', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'upcoming_milestones', label: '里程碑时间线', icon: <CalendarOutlined />, description: '近期里程碑时间线', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'velocity_chart', label: '速度趋势图', icon: <ThunderboltOutlined />, description: 'Sprint速度变化趋势', requiresProject: true, defaultWidth: 'full' },
  { widgetKey: 'sprint_burndown', label: 'Sprint燃尽图', icon: <FireOutlined />, description: '活跃Sprint的燃尽图', requiresProject: true, defaultWidth: 'full' },
  { widgetKey: 'time_summary', label: '工时汇总', icon: <ClockCircleOutlined />, description: '本周工时统计汇总', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'project_progress', label: '项目进度条', icon: <FileProtectOutlined />, description: '项目整体完成进度', requiresProject: true, defaultWidth: 'half' },
  { widgetKey: 'recent_activity', label: '最近动态', icon: <ThunderboltOutlined />, description: '最近的团队操作动态', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'upcoming_deadlines', label: '即将到期任务', icon: <WarningOutlined />, description: '未来7天内到期任务', requiresProject: false, defaultWidth: 'half' },
  { widgetKey: 'project_health', label: '项目健康度', icon: <TeamOutlined />, description: '所有活跃项目进度总览', requiresProject: false, defaultWidth: 'full' },
];

const DEFAULT_WIDGET_KEYS = [
  'project_stats', 'task_status_chart', 'daily_trend', 'delayed_tasks',
  'upcoming_milestones', 'time_summary', 'recent_activity', 'upcoming_deadlines',
];

const STATUS_LABELS: Record<string, string> = {
  todo: '待办', in_progress: '进行中', done: '已完成', blocked: '已阻塞',
};

const COLORS = ['#8c8c8c', '#0891b2', '#52c41a', '#ff4d4f'];

const ACTION_LABELS: Record<string, string> = {
  CREATE: '创建了', UPDATE: '更新了', DELETE: '删除了', RESTORE: '恢复了',
  COMPLETE: '完成了', ASSIGN: '分配了', COMMENT: '评论了',
};

const ENTITY_LABELS: Record<string, string> = {
  task: '任务', requirement: '需求', project: '项目', wiki: 'Wiki',
  milestone: '里程碑', sprint: 'Sprint', report: '报告',
};

// ============ 可拖拽 Widget 卡片的包装组件 ============

interface SortableWidgetProps {
  id: string;
  editMode: boolean;
  meta?: WidgetMeta;
  onRemove: (key: string) => void;
  children: React.ReactNode;
  width?: 'half' | 'full';
}

const SortableWidget: FC<SortableWidgetProps> = ({ id, editMode, meta, onRemove, children, width }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !editMode });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative',
  };

  return (
    <Col
      ref={setNodeRef}
      style={style}
      xs={24}
      sm={width === 'full' ? 24 : 12}
      lg={width === 'full' ? 24 : 12}
    >
      <Card
        className={`dashboard-widget-card ${editMode ? 'dashboard-widget-card--editing' : ''}`}
        title={
          <Space>
            {editMode && (
              <span {...attributes} {...listeners} className="dashboard-drag-handle">
                <HolderOutlined />
              </span>
            )}
            {meta?.icon && <span style={{ color: '#0891b2' }}>{meta.icon}</span>}
            <span>{meta?.label || id}</span>
          </Space>
        }
        size="small"
        styles={{
          body: { padding: editMode ? '14px 16px' : undefined, minHeight: editMode ? 100 : undefined },
          header: { borderBottom: editMode ? '2px dashed rgba(22, 119, 255, 0.25)' : undefined },
        }}
        extra={
          editMode && (
            <Tooltip title="移除此Widget">
              <Button
                type="text"
                size="small"
                danger
                icon={<CloseOutlined />}
                onClick={() => onRemove(id)}
              />
            </Tooltip>
          )
        }
      >
        {children}
      </Card>
    </Col>
  );
};

// ============ 子组件：单个 Widget 渲染器 ============

interface WidgetRendererProps {
  widgetKey: string;
  projectId?: string;
  dashboardData?: DashboardOverview;
  velocityData?: VelocityData;
  sprintBurndown?: SprintBurndown;
  projectDashboard?: ProjectDashboard;
  timeSummary?: TimeSummaryData;
  activities?: ActivityEntry[];
  upcomingTasks?: UpcomingTask[];
  projectHealth?: ProjectHealthItem[];
}

const WidgetRenderer: FC<WidgetRendererProps> = ({
  widgetKey,
  projectId,
  dashboardData,
  velocityData,
  sprintBurndown,
  projectDashboard,
  timeSummary,
  activities,
  upcomingTasks,
  projectHealth,
}) => {
  switch (widgetKey) {
    // ========== 原有 Widgets ==========

    case 'project_stats':
      return (
        <Row gutter={[12, 12]}>
          <Col span={12}>
            <Card size="small">
              <Statistic title="任务总数" value={dashboardData?.myTaskCount ?? 0} styles={{ content: { color: '#0891b2', fontSize: 22 } }} />
            </Card>
          </Col>
          <Col span={12}>
            <Card size="small">
              <Statistic title="已完成" value={dashboardData?.completedCount ?? 0} styles={{ content: { color: '#52c41a', fontSize: 22 } }}
                suffix={(dashboardData?.myTaskCount ?? 0) > 0 ? `/${Math.round(((dashboardData?.completedCount ?? 0) / (dashboardData?.myTaskCount ?? 1)) * 100)}%` : ''}
              />
            </Card>
          </Col>
          <Col span={12}>
            <Card size="small">
              <Statistic title="进行中" value={dashboardData?.inProgressCount ?? 0} styles={{ content: { color: '#0891b2', fontSize: 22 } }} />
            </Card>
          </Col>
          <Col span={12}>
            <Card size="small">
              <Statistic title="延期" value={dashboardData?.delayedCount ?? 0}
                styles={{ content: { color: (dashboardData?.delayedCount ?? 0) > 0 ? '#cf1322' : '#3f8600', fontSize: 22 } }}
              />
            </Card>
          </Col>
        </Row>
      );

    case 'task_status_chart': {
      if (!dashboardData?.statusDistribution?.length) return <Empty description="暂无任务数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      const pieOption: EChartsOption = {
        tooltip: { trigger: 'item' },
        legend: { bottom: 0 },
        series: [{
          type: 'pie', radius: ['45%', '75%'], center: ['50%', '45%'],
          avoidLabelOverlap: false,
          itemStyle: { borderRadius: 4, borderColor: '#fff', borderWidth: 2 },
          label: { show: true, formatter: '{b}\n{d}%' },
          data: dashboardData.statusDistribution.map((item) => ({ name: STATUS_LABELS[item.name] || item.name, value: item.value })),
          color: COLORS,
        }],
      };
      return <LazyChart option={pieOption} style={{ height: 260 }} notMerge lazyUpdate />;
    }

    case 'daily_trend': {
      if (!dashboardData?.dailyCompletionTrend?.length) return <Empty description="暂无趋势数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      const lineOption: EChartsOption = {
        tooltip: { trigger: 'axis' },
        grid: { left: 40, right: 20, top: 20, bottom: 30 },
        xAxis: { type: 'category', data: dashboardData.dailyCompletionTrend.map((d) => d.date.substring(5)), axisLabel: { fontSize: 11 } },
        yAxis: { type: 'value', minInterval: 1 },
        series: [{
          type: 'line', data: dashboardData.dailyCompletionTrend.map((d) => d.count),
          smooth: true, symbol: 'circle', symbolSize: 6,
          lineStyle: { color: '#0891b2', width: 2 },
          itemStyle: { color: '#0891b2' },
          areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(22, 119, 255, 0.25)' }, { offset: 1, color: 'rgba(22, 119, 255, 0.02)' }] } },
        }],
      };
      return <LazyChart option={lineOption} style={{ height: 260 }} notMerge lazyUpdate />;
    }

    case 'delayed_tasks': {
      const columns: ColumnsType<DashboardOverview['delayedTasks'][number]> = [
        { title: '任务名称', dataIndex: 'title', key: 'title', ellipsis: true },
        { title: '项目', dataIndex: 'projectName', key: 'projectName', width: 100 },
        { title: '截止日期', dataIndex: 'endDate', key: 'endDate', width: 110, render: (d: string) => dayjs(d).format('MM-DD') },
        { title: '状态', dataIndex: 'status', key: 'status', width: 80, render: (s: string) => <Tag color="red">{STATUS_LABELS[s] || s}</Tag> },
      ];
      if (!dashboardData?.delayedTasks?.length) return <Empty description="暂无延期任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return <Table rowKey="id" dataSource={dashboardData.delayedTasks} columns={columns} pagination={false} size="small" scroll={{ y: 220 }} />;
    }

    case 'upcoming_milestones': {
      if (!dashboardData?.milestones?.length) return <Empty description="暂无里程碑" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return (
        <Timeline items={dashboardData.milestones.slice(0, 6).map((m) => ({
          color: m.completed ? 'green' : 'blue',
          icon: m.completed ? <CheckCircleOutlined /> : <ClockCircleOutlined />,
          content: (
            <div>
              <div style={{ fontWeight: 500 }}>{m.title}</div>
              <Space size={8} style={{ marginTop: 2 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(m.date).format('YYYY-MM-DD')}</Text>
                <Tag color={m.completed ? 'green' : 'processing'}>{m.completed ? '已完成' : '进行中'}</Tag>
              </Space>
            </div>
          ),
        }))} />
      );
    }

    case 'velocity_chart': {
      if (!velocityData?.sprints?.length) return <Empty description="暂无完成Sprint的速度数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      const trendLabel = velocityData.trend === 'up' ? '上升' : velocityData.trend === 'down' ? '下降' : '稳定';
      const trendColor = velocityData.trend === 'up' ? '#52c41a' : velocityData.trend === 'down' ? '#ff4d4f' : '#0891b2';
      return (
        <div>
          <div style={{ display: 'flex', gap: 16, marginBottom: 8 }}>
            <Statistic title="平均速度" value={velocityData.averageVelocity} suffix={velocityData.unit === 'storyPoints' ? '故事点' : '任务'} styles={{ content: { fontSize: 20 } }} />
            <Statistic title="趋势" value={trendLabel} styles={{ content: { color: trendColor, fontSize: 20 } }} />
          </div>
          <LazyChart option={{
            tooltip: { trigger: 'axis' }, legend: { data: ['计划', '已完成'], bottom: 0 },
            grid: { left: 50, right: 20, top: 20, bottom: 55 },
            xAxis: { type: 'category', data: velocityData.sprints.map((s) => s.name.length > 10 ? s.name.substring(0, 10) + '...' : s.name), axisLabel: { fontSize: 11 } },
            yAxis: { type: 'value', minInterval: 1 },
            series: [
              { name: '计划', type: 'line', data: velocityData.sprints.map((s) => velocityData.unit === 'storyPoints' ? s.totalStoryPoints : s.totalTasks), smooth: true, symbol: 'diamond', symbolSize: 8, lineStyle: { color: '#0891b2', width: 2 }, itemStyle: { color: '#0891b2' } },
              { name: '已完成', type: 'line', data: velocityData.sprints.map((s) => s.velocityUnit), smooth: true, symbol: 'circle', symbolSize: 8, lineStyle: { color: '#52c41a', width: 2 }, itemStyle: { color: '#52c41a' } },
            ],
          }} style={{ height: 220 }} notMerge lazyUpdate />
        </div>
      );
    }

    case 'sprint_burndown': {
      if (!sprintBurndown?.burndownData?.length) return <Empty description={projectId ? '暂无活跃Sprint' : '请先选择项目'} image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return (
        <div>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>{sprintBurndown.name} ({sprintBurndown.status === 'active' ? '进行中' : sprintBurndown.status})</Text>
          <LazyChart option={{
            tooltip: { trigger: 'axis' }, legend: { data: ['理想线', '实际线'], bottom: 0 },
            grid: { left: 50, right: 20, top: 20, bottom: 40 },
            xAxis: { type: 'category', data: sprintBurndown.burndownData.map((d) => dayjs(d.date).format('MM-DD')) },
            yAxis: { type: 'value', min: 0 },
            series: [
              { name: '理想线', type: 'line', data: sprintBurndown.burndownData.map((d) => d.ideal), lineStyle: { color: '#8c8c8c', type: 'dashed', width: 2 }, itemStyle: { color: '#8c8c8c' }, symbol: 'none' },
              { name: '实际线', type: 'line', step: 'end', data: sprintBurndown.burndownData.map((d) => d.remaining), lineStyle: { color: '#ff4d4f', width: 2 }, itemStyle: { color: '#ff4d4f' }, symbol: 'circle', symbolSize: 6, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(255, 77, 79, 0.2)' }, { offset: 1, color: 'rgba(255, 77, 79, 0.02)' }] } } },
            ],
          }} style={{ height: 250 }} notMerge lazyUpdate />
        </div>
      );
    }

    case 'time_summary': {
      if (!timeSummary?.weeklyHours?.length) return <Empty description="暂无工时数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return (
        <div>
          <Statistic title="本周工时" value={timeSummary.totalHours.toFixed(1)} suffix="h" styles={{ content: { fontSize: 20, color: '#0891b2' } }} style={{ marginBottom: 12 }} />
          <LazyChart option={{
            tooltip: { trigger: 'axis' }, grid: { left: 50, right: 20, top: 20, bottom: 30 },
            xAxis: { type: 'category', data: timeSummary.weeklyHours.map((d) => dayjs(d.date).format('MM-DD')) },
            yAxis: { type: 'value', name: '小时', minInterval: 0.5 },
            series: [{ type: 'bar', data: timeSummary.weeklyHours.map((d) => d.hours), itemStyle: { color: '#0891b2', borderRadius: [4, 4, 0, 0] }, barWidth: '50%' }],
          }} style={{ height: 220 }} notMerge lazyUpdate />
        </div>
      );
    }

    case 'project_progress': {
      if (!projectDashboard) return <Empty description={projectId ? '暂无项目数据' : '请先选择项目'} image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      const progressColor = projectDashboard.progress === 100 ? '#52c41a' : projectDashboard.progress >= 60 ? '#0891b2' : projectDashboard.progress >= 30 ? '#faad14' : '#ff4d4f';
      return (
        <div>
          <Statistic title={projectDashboard.name} value={projectDashboard.progress} suffix="%" styles={{ content: { color: progressColor, fontSize: 28 } }} />
          <Progress percent={projectDashboard.progress} strokeColor={progressColor} status={projectDashboard.progress === 100 ? 'success' : 'active'} style={{ marginTop: 12 }} />
          <Row gutter={12} style={{ marginTop: 16 }}>
            <Col span={12}><Text type="secondary">任务: {projectDashboard.completedTaskCount}/{projectDashboard.taskCount}</Text></Col>
            <Col span={12}><Text type="secondary">延期: {projectDashboard.delayedTaskCount}</Text></Col>
          </Row>
        </div>
      );
    }

    // ========== 新增 Widgets ==========

    case 'recent_activity': {
      if (!activities?.length) return <Empty description="暂无最近动态" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return (
        <div>
          {activities.slice(0, 8).map((item) => (
            <div key={item.id} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                <span>
                  <Text strong>{item.userName || '用户'}</Text>
                  <Text style={{ margin: '0 4px' }}>
                    {ACTION_LABELS[item.action] || item.action}
                  </Text>
                  <Tag style={{ fontSize: 11 }}>{ENTITY_LABELS[item.entityType] || item.entityType}</Tag>
                  <Text ellipsis style={{ maxWidth: 120, display: 'inline-block', verticalAlign: 'middle' }}>
                    {item.entityName}
                  </Text>
                </span>
                <Text type="secondary" style={{ fontSize: 11, flexShrink: 0 }}>
                  {dayjs(item.createdAt).format('MM-DD HH:mm')}
                </Text>
              </div>
            </div>
          ))}
        </div>
      );
    }

    case 'upcoming_deadlines': {
      const columns: ColumnsType<UpcomingTask> = [
        { title: '任务', dataIndex: 'title', key: 'title', ellipsis: true },
        { title: '负责人', dataIndex: 'assigneeName', key: 'assigneeName', width: 80 },
        {
          title: '剩余', dataIndex: 'daysLeft', key: 'daysLeft', width: 70,
          render: (d: number) => {
            const color = d <= 1 ? 'red' : d <= 3 ? 'orange' : 'blue';
            return <Tag color={color}>{d === 0 ? '今天' : d === 1 ? '明天' : `${d}天`}</Tag>;
          },
        },
      ];
      if (!upcomingTasks?.length) return <Empty description="未来7天内无到期任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      return <Table rowKey="id" dataSource={upcomingTasks} columns={columns} pagination={false} size="small" scroll={{ y: 220 }} />;
    }

    case 'project_health': {
      if (!projectHealth?.length) return <Empty description="暂无活跃项目" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
      const healthBars = projectHealth.map((p) => {
        const color = p.progress >= 80 ? '#52c41a' : p.progress >= 50 ? '#0891b2' : p.progress >= 25 ? '#faad14' : '#ff4d4f';
        const healthLabel = p.progress >= 80 ? '健康' : p.progress >= 50 ? '正常' : p.progress >= 25 ? '关注' : '风险';
        return (
          <div key={p.projectName} className="widget-health-item">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text strong>{p.projectName}</Text>
              <Space size={4}>
                <Tag color={color}>{healthLabel}</Tag>
                <Text type="secondary" style={{ fontSize: 11 }}>{p.completedCount}/{p.taskCount}</Text>
              </Space>
            </div>
            <Progress percent={p.progress} strokeColor={{ '0%': color, '100%': color }} size="small" format={() => `${p.progress}%`} />
            {p.delayedCount > 0 && (
              <Text type="danger" style={{ fontSize: 11 }}>
                <ExclamationCircleOutlined /> {p.delayedCount} 个任务延期
              </Text>
            )}
          </div>
        );
      });
      return <div style={{ maxHeight: 320, overflow: 'auto' }}>{healthBars}</div>;
    }

    default:
      return <Empty description="未知Widget" />;
  }
};

// ============ 主组件 ============

interface CustomDashboardProps {
  projectId?: string;
}

const CustomDashboard: FC<CustomDashboardProps> = ({ projectId: externalProjectId }) => {
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>(externalProjectId);
  const [widgetKeys, setWidgetKeys] = useState<string[]>([]);

  const effectiveProjectId = externalProjectId || selectedProjectId;

  // 拖拽传感器
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  // 获取用户 Widget 配置
  const { data: widgetConfig, isLoading: configLoading } = useQuery({
    queryKey: ['dashboard-widgets'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ widgets: WidgetConfig[] }>>('/api/users/me/dashboard-widgets');
      return res.data.data;
    },
  });

  useEffect(() => {
    if (widgetConfig?.widgets?.length) {
      setWidgetKeys(widgetConfig.widgets.sort((a, b) => a.position - b.position).map((w) => w.widgetKey));
    } else if (widgetConfig && !widgetConfig.widgets?.length) {
      setWidgetKeys(DEFAULT_WIDGET_KEYS);
    }
  }, [widgetConfig]);

  // 个人概览数据
  const { data: dashboardData, isLoading: overviewLoading } = useQuery({
    queryKey: ['dashboard-overview'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<DashboardOverview>>('/api/dashboard/overview');
      return res.data.data;
    },
    staleTime: 60000,
  });

  // 速度数据
  const { data: velocityData } = useQuery({
    queryKey: ['project-velocity', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return undefined;
      const res = await api.get<ApiResponse<VelocityData>>(`/api/projects/${effectiveProjectId}/velocity`);
      return res.data.data;
    },
    enabled: !!effectiveProjectId && widgetKeys.includes('velocity_chart'),
  });

  // Sprint 燃尽图
  const { data: sprintBurndown } = useQuery({
    queryKey: ['active-sprint-burndown', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return undefined;
      const sprintsRes = await api.get<ApiResponse<Array<{ id: string; name: string; status: string }>>>(`/api/projects/${effectiveProjectId}/sprints`);
      const sprints = sprintsRes.data.data || [];
      const activeSprint = sprints.find((s) => s.status === 'active');
      if (!activeSprint) return undefined;
      const detailRes = await api.get<ApiResponse<SprintBurndown>>(`/api/sprints/${activeSprint.id}`);
      return detailRes.data.data || undefined;
    },
    enabled: !!effectiveProjectId && widgetKeys.includes('sprint_burndown'),
  });

  // 项目仪表盘
  const { data: projectDashboard } = useQuery({
    queryKey: ['project-dashboard', effectiveProjectId],
    queryFn: async () => {
      if (!effectiveProjectId) return undefined;
      const res = await api.get<ApiResponse<ProjectDashboard>>(`/api/projects/${effectiveProjectId}/dashboard`);
      return res.data.data;
    },
    enabled: !!effectiveProjectId && widgetKeys.includes('project_progress'),
  });

  // 工时汇总
  const { data: timeSummary } = useQuery({
    queryKey: ['time-summary'],
    queryFn: async () => {
      const today = dayjs();
      const startOfWeek = today.startOf('week');
      const endOfWeek = today.endOf('week');

      // 一次性查询整周工时，避免逐日查询（性能优化：7次请求 → 1次请求）
      const res = await api.get<ApiResponse<Array<{ date?: string; hours: number }>>>('/api/my/time-entries', {
        params: {
          startDate: startOfWeek.format('YYYY-MM-DD'),
          endDate: endOfWeek.format('YYYY-MM-DD'),
          pageSize: '500',
        },
      });
      const entries = res.data.data || [];

      // 按天分组聚合
      const dayMap = new Map<string, number>();
      for (const entry of entries) {
        const dayKey = (entry.date || '').substring(0, 10);
        dayMap.set(dayKey, (dayMap.get(dayKey) || 0) + (entry.hours || 0));
      }

      const weeklyHours: Array<{ date: string; hours: number }> = [];
      let totalHours = 0;
      for (let i = 0; i < 7; i++) {
        const date = startOfWeek.add(i, 'day');
        const dateStr = date.format('YYYY-MM-DD');
        const hours = Math.round((dayMap.get(dateStr) || 0) * 10) / 10;
        weeklyHours.push({ date: dateStr, hours });
        totalHours += hours;
      }
      return { totalHours: Math.round(totalHours * 10) / 10, weeklyHours } as TimeSummaryData;
    },
    enabled: widgetKeys.includes('time_summary'),
    staleTime: 300000,
  });

  // 最近动态 (新增)
  const { data: activities } = useQuery({
    queryKey: ['recent-activities'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ActivityEntry[]>>('/api/audit-logs', {
        params: { pageSize: '20', page: '1' },
      });
      return (res.data.data || []) as ActivityEntry[];
    },
    enabled: widgetKeys.includes('recent_activity'),
    staleTime: 60000,
  });

  // 即将到期任务 (新增)
  const { data: upcomingTasks } = useQuery({
    queryKey: ['upcoming-deadlines'],
    queryFn: async () => {
      const today = dayjs();
      const endDate = today.add(7, 'day');
      const res = await api.get<ApiResponse<UpcomingTask[]>>('/api/tasks', {
        params: {
          endDateBefore: endDate.format('YYYY-MM-DD'),
          endDateAfter: today.format('YYYY-MM-DD'),
          status: 'todo,in_progress',
          pageSize: '50',
        },
      });
      const tasks = (res.data.data || []) as UpcomingTask[];
      return tasks.map((t) => ({
        ...t,
        daysLeft: dayjs(t.endDate).diff(today, 'day'),
      }));
    },
    enabled: widgetKeys.includes('upcoming_deadlines'),
    staleTime: 60000,
  });

  // 项目健康度 (新增)
  const { data: projectHealth } = useQuery({
    queryKey: ['project-health'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects', { params: { status: 'active', pageSize: '50' } });
      const projects = (res.data.data || []) as ProjectItem[];
      const healthData: ProjectHealthItem[] = [];
      for (const p of projects) {
        try {
          const dashRes = await api.get<ApiResponse<ProjectDashboard>>(`/api/projects/${p.id}/dashboard`);
          const d = dashRes.data.data;
          if (d) {
            healthData.push({
              projectName: p.name,
              progress: d.progress,
              taskCount: d.taskCount,
              completedCount: d.completedTaskCount,
              delayedCount: d.delayedTaskCount,
              status: p.status,
            });
          }
        } catch {
          // skip
        }
      }
      return healthData;
    },
    enabled: widgetKeys.includes('project_health'),
    staleTime: 120000,
  });

  // 项目列表
  const { data: projectList = [] } = useQuery({
    queryKey: ['project-list-select'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ProjectItem[]>>('/api/projects', { params: { pageSize: '100' } });
      return (res.data.data || []).filter((p: ProjectItem) => p.status === 'active');
    },
    staleTime: 300000,
  });

  // 保存 Widget 配置
  const saveMutation = useMutation({
    mutationFn: async (keys: string[]) => {
      const widgets = keys.map((key, index) => {
        const meta = AVAILABLE_WIDGETS.find((w) => w.widgetKey === key);
        return { widgetKey: key, position: index, width: meta?.defaultWidth || 'half', config: {} };
      });
      const res = await api.put('/api/users/me/dashboard-widgets', { widgets });
      return res.data;
    },
    onSuccess: () => {
      toast.success('布局已保存');
      queryClient.invalidateQueries({ queryKey: ['dashboard-widgets'] });
      setEditMode(false);
    },
    onError: () => toast.error('保存布局失败'),
  });

  const removeWidget = useCallback((key: string) => {
    setWidgetKeys((prev) => prev.filter((k) => k !== key));
  }, []);

  const addWidget = useCallback((key: string) => {
    setWidgetKeys((prev) => {
      if (prev.includes(key)) return prev;
      return [...prev, key];
    });
  }, []);

  // 拖拽结束处理
  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setWidgetKeys((prev) => {
        const oldIndex = prev.indexOf(active.id as string);
        const newIndex = prev.indexOf(over.id as string);
        if (oldIndex !== -1 && newIndex !== -1) {
          return arrayMove(prev, oldIndex, newIndex);
        }
        return prev;
      });
    }
  }, []);

  // 需要项目选择器的 widget
  const needsProject = widgetKeys.some((k) =>
    AVAILABLE_WIDGETS.find((w) => w.widgetKey === k)?.requiresProject,
  );

  const addableWidgets = AVAILABLE_WIDGETS.filter((w) => !widgetKeys.includes(w.widgetKey));

  const addMenuItems: MenuProps['items'] = addableWidgets.map((w) => ({
    key: w.widgetKey,
    icon: w.icon,
    label: (
      <div>
        <Text strong>{w.label}</Text>
        <br />
        <Text type="secondary" style={{ fontSize: 12 }}>{w.description}</Text>
      </div>
    ),
    onClick: () => addWidget(w.widgetKey),
  }));

  const getWidgetMeta = (key: string) => AVAILABLE_WIDGETS.find((w) => w.widgetKey === key);

  if (configLoading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 100 }}><Spin size="large" /></div>;
  }

  const activeKeys = widgetKeys.length > 0 ? widgetKeys : DEFAULT_WIDGET_KEYS;

  return (
    <div className="custom-dashboard">
      {/* 顶部操作栏 */}
      <div className="custom-dashboard-toolbar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: 12,
      }}>
        <Space>
          <Title level={4} style={{ margin: 0 }}>自定义视图</Title>
          {editMode && (
            <Tag color="processing" style={{ marginLeft: 8 }}>拖拽卡片可调整排序</Tag>
          )}
          {needsProject && (
            <Select
              style={{ width: 200 }}
              placeholder="选择项目"
              value={effectiveProjectId}
              onChange={(val) => setSelectedProjectId(val)}
              allowClear
              options={projectList.map((p) => ({ label: p.name, value: p.id }))}
              notFoundContent={<Spin size="small" />}
            />
          )}
        </Space>
        <Space>
          {editMode ? (
            <>
              <Dropdown menu={{ items: addMenuItems }} disabled={addableWidgets.length === 0} trigger={['click']}>
                <Button icon={<PlusOutlined />}>
                  添加Widget ({addableWidgets.length} 可用)
                </Button>
              </Dropdown>
              <Button type="primary" icon={<SaveOutlined />} onClick={() => saveMutation.mutate(activeKeys)} loading={saveMutation.isPending}>
                保存布局
              </Button>
              <Button onClick={() => {
                setEditMode(false);
                if (widgetConfig?.widgets?.length) {
                  setWidgetKeys(widgetConfig.widgets.sort((a, b) => a.position - b.position).map((w) => w.widgetKey));
                }
              }}>
                取消
              </Button>
            </>
          ) : (
            <Button icon={<EditOutlined />} onClick={() => setEditMode(true)}>
              自定义布局
            </Button>
          )}
        </Space>
      </div>

      {/* 可拖拽 Widget 网格 */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={activeKeys} strategy={rectSortingStrategy}>
          <Row gutter={[16, 16]}>
            {activeKeys.map((key) => {
              const meta = getWidgetMeta(key);
              const needsProj = meta?.requiresProject;
              const projMissing = needsProj && !effectiveProjectId;

              return (
                <SortableWidget
                  key={key}
                  id={key}
                  editMode={editMode}
                  meta={meta}
                  onRemove={removeWidget}
                  width={widgetConfig?.widgets?.find((w) => w.widgetKey === key)?.width || meta?.defaultWidth}
                >
                  {overviewLoading && key === 'project_stats' ? (
                    <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
                  ) : projMissing ? (
                    <Empty description="请先选择项目" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                  ) : (
                    <WidgetRenderer
                      widgetKey={key}
                      projectId={effectiveProjectId}
                      dashboardData={dashboardData}
                      velocityData={velocityData}
                      sprintBurndown={sprintBurndown}
                      projectDashboard={projectDashboard}
                      timeSummary={timeSummary}
                      activities={activities}
                      upcomingTasks={upcomingTasks}
                      projectHealth={projectHealth}
                    />
                  )}
                </SortableWidget>
              );
            })}
          </Row>
        </SortableContext>
      </DndContext>

      {activeKeys.length === 0 && (
        <Empty description="尚未添加任何Widget，点击「自定义布局」开始配置">
          <Button type="primary" icon={<EditOutlined />} onClick={() => setEditMode(true)}>
            自定义布局
          </Button>
        </Empty>
      )}
    </div>
  );
};

export default CustomDashboard;