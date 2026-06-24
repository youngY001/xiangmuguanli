import React, { useMemo, useState, useCallback, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Row, Col, Card, Table, Typography, Space, Empty, Timeline, Tag, Progress,
  Button, Tooltip, List, Divider,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined,
  EyeOutlined, UpOutlined, DownOutlined, FireOutlined, PieChartOutlined,
  LineChartOutlined, FlagOutlined, CalendarOutlined, ThunderboltOutlined,
  PlusOutlined, EditOutlined, DeleteOutlined, SwapOutlined, UserOutlined,
  ProjectOutlined, FileTextOutlined, RocketOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { extractDataWithDefault } from '@/utils/apiHelpers';
import ChartErrorBoundary from '@/components/feedback/ChartErrorBoundary';
import AnimatedCounter from '@/components/ui/AnimatedCounter';

dayjs.extend(isoWeek);

const { Text } = Typography;

export interface DashboardOverview {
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

export interface SprintBurndownData {
  id: string;
  name: string;
  status: string;
  burndownData: Array<{ date: string; remaining: number; ideal: number }>;
  hasStoryPoints: boolean;
}

export interface ProjectItem {
  id: string;
  name: string;
  status: string;
}

interface ActivityItem {
  id: string;
  action: string;
  entityType: string;
  entityName: string;
  projectName: string;
  createdAt: string;
  details: Record<string, unknown> | null;
}

interface WeeklySummary {
  weekStart: string;
  weekEnd: string;
  completedThisWeek: number;
  createdThisWeek: number;
  totalInProgress: number;
  totalDelayed: number;
  totalHoursThisWeek: number;
  upcomingDeadlines: Array<{
    id: string;
    title: string;
    endDate: string;
    projectName: string;
    priority: string;
  }>;
}

const STATUS_LABELS: Record<string, string> = {
  todo: '待办', in_progress: '进行中', done: '已完成', blocked: '已阻塞', pending_review: '待审核',
  review: '评审中',
};

const ACTION_CONFIG: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
  CREATE: { icon: <PlusOutlined />, color: '#52c41a', label: '创建了' },
  UPDATE: { icon: <EditOutlined />, color: '#0891b2', label: '更新了' },
  DELETE: { icon: <DeleteOutlined />, color: '#ff4d4f', label: '删除了' },
  ASSIGN: { icon: <UserOutlined />, color: '#9333ea', label: '分配了' },
  STATUS_CHANGE: { icon: <SwapOutlined />, color: '#fa8c16', label: '变更了' },
  COMPLETE: { icon: <CheckCircleOutlined />, color: '#52c41a', label: '完成了' },
};

const ENTITY_ICONS: Record<string, React.ReactNode> = {
  task: <ProjectOutlined />,
  project: <RocketOutlined />,
  requirement: <FileTextOutlined />,
  milestone: <FlagOutlined />,
};

const COLORS = ['#8c8c8c', '#0891b2', '#52c41a', '#ff4d4f'];

interface PersonalViewProps {
  data: DashboardOverview;
  sprintBurndown?: SprintBurndownData;
  onViewTask?: (taskId: string) => void;
}

const PersonalView: FC<PersonalViewProps> = ({ data, sprintBurndown, onViewTask }) => {
  const navigate = useNavigate();

  const [sectionsCollapsed, setSectionsCollapsed] = useState<Record<string, boolean>>({
    charts: false, delayed: false, milestones: false, burndown: false, weekly: false, activity: false,
  });

  const toggleSection = useCallback((key: string) => {
    setSectionsCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const { data: weeklySummary } = useQuery({
    queryKey: ['dashboard-weekly-summary'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<WeeklySummary>>('/api/dashboard/weekly-summary');
      return extractDataWithDefault(res, null) as WeeklySummary | null;
    },
    staleTime: 120000,
  });

  const { data: activities = [] } = useQuery({
    queryKey: ['dashboard-activity'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<ActivityItem[]>>('/api/dashboard/activity', { params: { limit: 15 } });
      return extractDataWithDefault(res, [] as ActivityItem[]);
    },
    staleTime: 60000,
  });

  const healthScore = useMemo(() => {
    if (!data || data.myTaskCount === 0) return null;
    const completionRate = data.completedCount / data.myTaskCount;
    const delayPenalty = data.delayedCount / Math.max(data.myTaskCount, 1);
    const score = Math.max(0, Math.min(100, Math.round((completionRate * 80) + (20 * (1 - delayPenalty)))));
    let level: 'good' | 'warning' | 'danger' = 'good';
    if (score < 40) level = 'danger';
    else if (score < 70) level = 'warning';
    let label = '状况良好'; let emoji = '✅';
    if (level === 'warning') { label = '需要关注'; emoji = '⚠️'; }
    if (level === 'danger') { label = '需立即处理'; emoji = '🔴'; }
    return { score, level, label, emoji };
  }, [data]);

  const onPieChartClick = useMemo(() => ({
    click: (params: { name: string }) => {
      const statusKey = Object.entries(STATUS_LABELS).find(([, v]) => v === params.name)?.[0];
      if (statusKey) {
        const selectedProjectId = new URLSearchParams(window.location.search).get('projectId');
        const queryStr = selectedProjectId ? `?status=${statusKey}&projectId=${selectedProjectId}` : `?status=${statusKey}`;
        navigate(`/scheduling${queryStr}`);
      }
    },
  }), [navigate]);

  const pieOption: EChartsOption = useMemo(() => {
    if (!data?.statusDistribution?.length) return {};
    return {
      animation: true, animationDuration: 800, animationEasing: 'cubicOut',
      tooltip: { trigger: 'item', formatter: '{b}: {c} 个任务 ({d}%)' },
      legend: { bottom: 0 },
      series: [{
        type: 'pie', radius: ['50%', '78%'], center: ['50%', '45%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 3 },
        label: { show: true, formatter: '{b}\n{d}%', fontSize: 12 },
        emphasis: { scaleSize: 8, label: { fontSize: 16, fontWeight: 'bold' } },
        data: data.statusDistribution.map((item) => ({ name: STATUS_LABELS[item.name] || item.name, value: item.value })),
        color: COLORS,
      }],
    };
  }, [data]);

  const lineOption: EChartsOption = useMemo(() => {
    if (!data?.dailyCompletionTrend?.length) return {};
    return {
      animation: true, animationDuration: 1000, animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'axis',
        formatter: (params: unknown) => {
          const p = (params as Array<{ axisValueLabel: string; value: number }>)[0];
          return `📅 ${p.axisValueLabel}<br/>✅ 完成任务: <b>${p.value}</b> 个`;
        },
        backgroundColor: '#fff', borderColor: '#e8e8e8', textStyle: { color: '#333' },
        extraCssText: 'box-shadow: 0 2px 8px rgba(0,0,0,0.12); border-radius: 8px;',
      },
      grid: { left: 40, right: 20, top: 20, bottom: 30 },
      xAxis: {
        type: 'category', data: data.dailyCompletionTrend.map((d) => d.date.substring(5)),
        axisLabel: { fontSize: 11 }, axisLine: { lineStyle: { color: '#e8e8e8' } },
      },
      yAxis: {
        type: 'value', minInterval: 1, axisLine: { show: false },
        axisTick: { show: false }, splitLine: { lineStyle: { color: '#f5f5f5' } },
      },
      series: [{
        type: 'line', data: data.dailyCompletionTrend.map((d) => d.count),
        smooth: true, symbol: 'circle', symbolSize: 6,
        lineStyle: { color: '#0891b2', width: 2.5 }, itemStyle: { color: '#0891b2' },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(22, 119, 255, 0.22)' },
              { offset: 1, color: 'rgba(22, 119, 255, 0.01)' },
            ],
          },
        },
        markLine: data.dailyCompletionTrend.length > 0 ? {
          silent: true,
          data: [{ type: 'average', name: '平均值', label: { formatter: '平均\n{b}' }, lineStyle: { color: '#faad14', type: 'dashed' } }],
        } : undefined,
      }],
    };
  }, [data]);

  const delayedColumns: ColumnsType<DashboardOverview['delayedTasks'][number]> = useMemo(() => [
    {
      title: '任务名称', dataIndex: 'title', key: 'title', ellipsis: true,
      render: (t: string, r) => (
        <Space size={4}>
          <ExclamationCircleOutlined style={{ color: '#ff4d4f', fontSize: 12 }} />
          <Tooltip title={t}><Text ellipsis style={{ maxWidth: 180, display: 'inline-block' }}>{t}</Text></Tooltip>
          {onViewTask && <Button type="link" size="small" icon={<EyeOutlined />} onClick={(e) => { e.stopPropagation(); onViewTask(r.id); }} />}
        </Space>
      ),
    },
    { title: '项目', dataIndex: 'projectName', key: 'projectName', width: 100, render: (n: string) => <Tag style={{ fontSize: 11 }}>{n}</Tag> },
    { title: '截止', dataIndex: 'endDate', key: 'endDate', width: 90, render: (d: string) => <Tooltip title={dayjs(d).fromNow()}><Text style={{ fontSize: 12, color: '#ff4d4f' }}>{dayjs(d).format('MM-DD')}</Text></Tooltip> },
    { title: '状态', dataIndex: 'status', key: 'status', width: 80, render: (s: string) => <Tag color="red" style={{ fontSize: 11 }}>{STATUS_LABELS[s] || s}</Tag> },
  ], [onViewTask]);

  const summaryData = useMemo(() => {
    if (!data || data.myTaskCount === 0) return null;
    return [
      { label: '任务总数', value: data.myTaskCount, color: '#0891b2' },
      { label: '已完成', value: data.completedCount, color: '#52c41a', extra: data.myTaskCount > 0 ? `${Math.round((data.completedCount / data.myTaskCount) * 100)}%` : '' },
      { label: '进行中', value: data.inProgressCount, color: '#0891b2' },
      { label: '已延期', value: data.delayedCount, color: data.delayedCount > 0 ? '#ff4d4f' : '#52c41a' },
    ];
  }, [data]);

  const burndownOption: EChartsOption = useMemo(() => {
    if (!sprintBurndown?.burndownData?.length) return {};
    return {
      animation: true, animationDuration: 1000,
      tooltip: { trigger: 'axis', backgroundColor: '#fff', borderColor: '#e8e8e8', textStyle: { color: '#333' }, extraCssText: 'box-shadow: 0 2px 8px rgba(0,0,0,0.12); border-radius: 8px;' },
      legend: { data: ['理想线', '实际线'], bottom: 0 },
      grid: { left: 55, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: sprintBurndown.burndownData.map((d) => dayjs(d.date).format('MM-DD')), axisLine: { lineStyle: { color: '#e8e8e8' } } },
      yAxis: { type: 'value', name: sprintBurndown.hasStoryPoints ? '故事点' : '任务数', min: 0, axisLine: { show: false }, splitLine: { lineStyle: { color: '#f5f5f5' } } },
      series: [
        { name: '理想线', type: 'line', data: sprintBurndown.burndownData.map((d) => d.ideal), lineStyle: { color: '#8c8c8c', type: 'dashed', width: 2 }, itemStyle: { color: '#8c8c8c' }, symbol: 'none' },
        { name: '实际线', type: 'line', step: 'end', data: sprintBurndown.burndownData.map((d) => d.remaining), lineStyle: { color: '#ff4d4f', width: 2.5 }, itemStyle: { color: '#ff4d4f' }, symbol: 'circle', symbolSize: 7, areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(255, 77, 79, 0.2)' }, { offset: 1, color: 'rgba(255, 77, 79, 0.01)' }] } } },
      ],
    };
  }, [sprintBurndown]);

  const pendingMilestoneCount = useMemo(() => data.milestones?.filter((m) => !m.completed).length ?? 0, [data.milestones]);

  const weeklyProgressPercent = useMemo(() => {
    if (!weeklySummary) return 0;
    const total = weeklySummary.completedThisWeek + weeklySummary.totalInProgress + weeklySummary.totalDelayed;
    return total > 0 ? Math.round((weeklySummary.completedThisWeek / total) * 100) : 0;
  }, [weeklySummary]);

  if (!data) return <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />;

  return (
    <div className="personal-view">
      {healthScore && (
        <Card size="small" className={`dashboard-stat-card health-score-card health-score-card--${healthScore.level}`}
          style={{ marginBottom: 20, background: `linear-gradient(135deg, ${healthScore.level === 'good' ? 'var(--color-bg-green)' : healthScore.level === 'warning' ? 'var(--color-bg-gold)' : 'var(--color-bg-red)'} 0%, var(--color-bg-container) 100%)` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
            <Space size={12}>
              <span className={`health-indicator health-indicator--${healthScore.level}`} />
              <div>
                <Text strong style={{ fontSize: 15 }}>项目健康度</Text><br />
                <Text type="secondary" style={{ fontSize: 12 }}>基于任务完成率和延期情况综合评估</Text>
              </div>
            </Space>
            <Space size={24} align="center">
              {summaryData && (
                <Space size={0} separator={null}>
                  {summaryData.map((s, i) => (
                    <React.Fragment key={s.label}>
                      {i > 0 && <div className="health-score-divider" />}
                      <div style={{ textAlign: 'center', padding: '0 8px' }}>
                        <AnimatedCounter value={s.value} style={{ fontSize: 22, fontWeight: 700, color: s.color, lineHeight: 1.2 }} duration={1.0} easing="easeOutBack" />
                        <div style={{ fontSize: 11, color: 'var(--color-text-tertiary)', marginTop: 2 }}>{s.label}</div>
                        {s.extra && <Tag color="green" style={{ fontSize: 10, marginTop: 2 }}>{s.extra}</Tag>}
                      </div>
                    </React.Fragment>
                  ))}
                </Space>
              )}
              <div className="health-score-progress">
                <Progress type="circle" percent={healthScore.score} size={64}
                  strokeColor={healthScore.level === 'good' ? { '0%': '#52c41a', '100%': '#95de64' } : healthScore.level === 'warning' ? { '0%': '#faad14', '100%': '#ffd666' } : { '0%': '#ff4d4f', '100%': '#ff7875' }}
                  strokeWidth={8} format={(p) => `${p}`} />
                <Text strong style={{ fontSize: 13, marginTop: 2 }}>{healthScore.score} 分</Text>
              </div>
            </Space>
          </div>
        </Card>
      )}

      {/* ========== 本周摘要 ========== */}
      {weeklySummary && (
        <Card
          size="small"
          className="personal-chart-card"
          style={{ marginBottom: 20, borderLeft: '4px solid #0891b2' }}
          title={
            <div className="dashboard-section-title">
              <CalendarOutlined style={{ color: '#0891b2' }} />
              本周摘要
              <Tag color="blue" style={{ fontSize: 11 }}>
                {dayjs(weeklySummary.weekStart).format('MM/DD')} - {dayjs(weeklySummary.weekEnd).format('MM/DD')}
              </Tag>
            </div>
          }
          extra={
            <Tooltip title={sectionsCollapsed.weekly ? '展开' : '折叠'}>
              <Button type="text" className="card-collapse-btn" size="small"
                icon={sectionsCollapsed.weekly ? <DownOutlined /> : <UpOutlined />}
                onClick={(e) => { e.stopPropagation(); toggleSection('weekly'); }} />
            </Tooltip>
          }
        >
          <div style={{ display: sectionsCollapsed.weekly ? 'none' : 'block' }}>
            <Row gutter={[16, 12]} style={{ marginBottom: 16 }}>
              <Col span={6}>
                <div style={{ textAlign: 'center' }}>
                  <AnimatedCounter value={weeklySummary.completedThisWeek} style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }} duration={0.8} easing="easeOutBack" />
                  <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 4 }}>本周完成</div>
                </div>
              </Col>
              <Col span={6}>
                <div style={{ textAlign: 'center' }}>
                  <AnimatedCounter value={weeklySummary.createdThisWeek} style={{ fontSize: 28, fontWeight: 700, color: '#0891b2' }} duration={0.8} easing="easeOutBack" />
                  <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 4 }}>本周新增</div>
                </div>
              </Col>
              <Col span={6}>
                <div style={{ textAlign: 'center' }}>
                  <AnimatedCounter value={weeklySummary.totalHoursThisWeek} style={{ fontSize: 28, fontWeight: 700, color: '#9333ea' }} duration={0.8} easing="easeOutBack" />
                  <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 4 }}>工时 (h)</div>
                </div>
              </Col>
              <Col span={6}>
                <div style={{ textAlign: 'center' }}>
                  <Progress type="circle" percent={weeklyProgressPercent} size={48} strokeColor={{ '0%': '#0891b2', '100%': '#52c41a' }} strokeWidth={6} format={(p) => `${p}%`} />
                  <div style={{ fontSize: 12, color: 'var(--color-text-tertiary)', marginTop: 4 }}>完成率</div>
                </div>
              </Col>
            </Row>
            {weeklySummary.upcomingDeadlines.length > 0 && (
              <>
                <Divider style={{ marginTop: 8, marginRight: 0, marginBottom: 12, marginLeft: 0 }} />
                <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>本周即将截止</Text>
                <List
                  size="small"
                  dataSource={weeklySummary.upcomingDeadlines}
                  renderItem={(item) => (
                    <List.Item style={{ padding: '4px 0', border: 'none', cursor: 'pointer' }}
                      onClick={() => navigate(`/scheduling?taskId=${item.id}`)}>
                      <Space size={8}>
                        <ClockCircleOutlined style={{ color: '#fa8c16', fontSize: 12 }} />
                        <Text style={{ fontSize: 13 }} ellipsis>{item.title}</Text>
                        <Tag style={{ fontSize: 10 }}>{item.projectName}</Tag>
                      </Space>
                      <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(item.endDate).format('MM/DD')}</Text>
                    </List.Item>
                  )}
                />
              </>
            )}
          </div>
        </Card>
      )}

      {/* ========== 图表区 ========== */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} lg={12}>
          <Card title={<div className="dashboard-section-title"><PieChartOutlined /> 任务状态分布</div>} className="personal-chart-card"
            extra={<Tooltip title={sectionsCollapsed.charts ? '展开' : '折叠'}><Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.charts ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('charts'); }} /></Tooltip>}>
            <div style={{ display: sectionsCollapsed.charts ? 'none' : 'block' }}>
              {data.statusDistribution?.length > 0 ? (
                <ChartErrorBoundary><LazyChart option={pieOption} style={{ height: 300 }} notMerge lazyUpdate onEvents={onPieChartClick} /></ChartErrorBoundary>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span>暂无任务数据<br /><Text type="secondary" style={{ fontSize: 12 }}>创建任务后将显示状态分布</Text></span>} />
              )}
            </div>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title={<div className="dashboard-section-title"><LineChartOutlined /> 近期完成趋势</div>} className="personal-chart-card"
            extra={<Tooltip title={sectionsCollapsed.charts ? '展开' : '折叠'}><Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.charts ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('charts'); }} /></Tooltip>}>
            <div style={{ display: sectionsCollapsed.charts ? 'none' : 'block' }}>
              {data.dailyCompletionTrend?.length > 0 ? (
                <ChartErrorBoundary><LazyChart option={lineOption} style={{ height: 300 }} notMerge lazyUpdate /></ChartErrorBoundary>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span>暂无完成记录<br /><Text type="secondary" style={{ fontSize: 12 }}>完成任务后将显示趋势图</Text></span>} />
              )}
            </div>
          </Card>
        </Col>
      </Row>

      {/* ========== 延期任务 + 最近活动 ========== */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={14}>
          <Card
            title={<div className="dashboard-section-title"><ExclamationCircleOutlined style={{ color: data.delayedTasks?.length > 0 ? '#ff4d4f' : '#52c41a' }} />延期任务{data.delayedTasks?.length > 0 && <Tag color="red" style={{ fontSize: 11 }}>{data.delayedTasks.length}</Tag>}</div>}
            className="personal-chart-card"
            extra={<Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.delayed ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('delayed'); }} />}
          >
            <div style={{ display: sectionsCollapsed.delayed ? 'none' : 'block' }}>
              {data.delayedTasks?.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span>暂无延期任务<br /><Text type="secondary" style={{ fontSize: 12 }}>所有任务都在计划内</Text></span>} />
              ) : (
                <Table rowKey="id" dataSource={data.delayedTasks} columns={delayedColumns}
                  pagination={data.delayedTasks.length > 8 ? { pageSize: 8, size: 'small', showSizeChanger: false } : false}
                  size="small" rowClassName={() => 'delayed-task-row'} />
              )}
            </div>
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card
            title={<div className="dashboard-section-title"><ThunderboltOutlined style={{ color: '#fa8c16' }} />最近活动</div>}
            className="personal-chart-card"
            extra={<Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.activity ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('activity'); }} />}
          >
            <div style={{ display: sectionsCollapsed.activity ? 'none' : 'block' }}>
              {activities.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无活动记录" />
              ) : (
                <div style={{ maxHeight: 340, overflow: 'auto', paddingRight: 4 }}>
                  <Timeline
                    items={activities.slice(0, 12).map((a) => {
                      const cfg = ACTION_CONFIG[a.action] || ACTION_CONFIG.UPDATE;
                      const entityIcon = ENTITY_ICONS[a.entityType] || <ProjectOutlined />;
                      return {
                        color: a.action === 'DELETE' ? 'red' : a.action === 'CREATE' ? 'green' : 'blue',
                        icon: React.cloneElement(cfg.icon as React.ReactElement, { style: { fontSize: 12 } }),
                        content: (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Text style={{ fontSize: 13, fontWeight: 500 }}>
                                {cfg.label}
                              </Text>
                              <Space size={4}>
                                {React.cloneElement(entityIcon as React.ReactElement, { style: { fontSize: 12, color: '#8c8c8c' } })}
                                <Text style={{ fontSize: 13 }} ellipsis>{a.entityName || a.entityType}</Text>
                              </Space>
                            </div>
                            <Space size={8} style={{ marginTop: 4 }}>
                              {a.projectName && <Tag style={{ fontSize: 10 }}>{a.projectName}</Tag>}
                              <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(a.createdAt).fromNow()}</Text>
                            </Space>
                          </div>
                        ),
                      };
                    })}
                  />
                </div>
              )}
            </div>
          </Card>
        </Col>
      </Row>

      {/* ========== 里程碑 ========== */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card
            title={<div className="dashboard-section-title"><FlagOutlined />里程碑{pendingMilestoneCount > 0 && <Tag color="processing" style={{ fontSize: 11 }}>{pendingMilestoneCount} 待完成</Tag>}</div>}
            className="personal-chart-card"
            extra={<Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.milestones ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('milestones'); }} />}
          >
            <div style={{ display: sectionsCollapsed.milestones ? 'none' : 'block' }}>
              {data.milestones?.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={<span>暂无里程碑<br /><Text type="secondary" style={{ fontSize: 12 }}>为项目设置里程碑来追踪关键节点</Text></span>} />
              ) : (
                <div style={{ maxHeight: 200, overflow: 'auto', paddingRight: 4 }}>
                  <Timeline
                    items={data.milestones.slice(0, 10).map((m) => ({
                      color: m.completed ? 'green' : 'blue',
                      icon: m.completed ? <CheckCircleOutlined style={{ fontSize: 14 }} /> : <ClockCircleOutlined style={{ fontSize: 14 }} />,
                      content: (
                        <div>
                          <div style={{ fontWeight: 500, fontSize: 13 }}>{m.title}</div>
                          <Space size={8} style={{ marginTop: 4 }}>
                            <Tag color={m.completed ? 'green' : 'processing'} style={{ fontSize: 11 }}>{m.completed ? '已完成' : '进行中'}</Tag>
                            <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(m.date).format('YYYY-MM-DD')}</Text>
                            <Tooltip title={m.projectName}><Text type="secondary" style={{ fontSize: 11, maxWidth: 80 }} ellipsis>{m.projectName}</Text></Tooltip>
                          </Space>
                        </div>
                      ),
                    }))}
                  />
                </div>
              )}
            </div>
          </Card>
        </Col>
      </Row>

      {/* ========== Sprint 燃尽图 ========== */}
      {sprintBurndown && sprintBurndown.burndownData?.length > 0 && (
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col span={24}>
            <Card
              title={<div className="dashboard-section-title"><FireOutlined style={{ color: '#ff4d4f' }} />Sprint 燃尽图<Tag color="blue" style={{ fontSize: 11 }}>{sprintBurndown.name}</Tag></div>}
              className="burndown-card"
              extra={<Button type="text" className="card-collapse-btn" size="small" icon={sectionsCollapsed.burndown ? <DownOutlined /> : <UpOutlined />} onClick={(e) => { e.stopPropagation(); toggleSection('burndown'); }} />}
            >
              <div style={{ display: sectionsCollapsed.burndown ? 'none' : 'block' }}>
                <ChartErrorBoundary><LazyChart option={burndownOption} style={{ height: 300 }} notMerge lazyUpdate /></ChartErrorBoundary>
              </div>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default React.memo(PersonalView);
