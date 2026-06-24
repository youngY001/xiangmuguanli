import { useMemo, type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  Card, Row, Col, Select, Statistic, Typography, Spin, Empty, Table, Tag, Space,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  DashboardOutlined, RiseOutlined, FieldTimeOutlined, WarningOutlined,
  CheckCircleOutlined, SyncOutlined, FallOutlined, LineChartOutlined,
  TeamOutlined, BarChartOutlined,
} from '@ant-design/icons';
import LazyChart from '@/components/ui/LazyChart';
import type { EChartsOption } from 'echarts';
import dayjs from 'dayjs';
import api from '@/services/api';
import type { ApiResponse } from '@/services/api';
import { useChartTheme } from '@/hooks/useChartTheme';

const { Title, Text } = Typography;

// ============ 类型 ============

interface ProjectSimple {
  id: string;
  name: string;
}

interface SprintSimple {
  id: string;
  name: string;
  status: string;
  startDate?: string;
  endDate?: string;
}

interface ThroughputData {
  dailyThroughput: Array<{ date: string; count: number }>;
  weeklyThroughput: Array<{ weekStart: string; count: number }>;
  totalCompleted: number;
  avgPerDay: number;
}

interface LeadTimeData {
  leadTimes: Array<{ date: string; leadDays: number; priority: string }>;
  avgLeadTime: number;
  priorityAverages: Array<{ priority: string; avgDays: number }>;
  totalAnalyzed: number;
}

interface BottleneckData {
  byStatus: Array<{ status: string; count: number }>;
  byPriority: Array<{ priority: string; count: number }>;
  stuckTasks: Array<{ id: string; title: string; status: string; staledDays: number; priority: string }>;
}

interface SummaryData {
  totalTasks: number;
  doneTasks: number;
  inProgress: number;
  completionRate: number;
  throughput30: number;
  avgLeadTime: number;
  tasksRemaining: number;
}

interface BurndownData {
  idealLine: number[];
  actualLine: number[];
  dates: string[];
  totalPoints: number;
  completedPoints: number;
  message?: string;
}

interface BurnupData {
  scopeLine: number[];
  completedLine: number[];
  dates: string[];
  message?: string;
}

interface CfdStatusData {
  key: string;
  label: string;
  data: number[];
}

interface CfdData {
  dates: string[];
  statuses: CfdStatusData[];
}

interface TeamWorkloadItem {
  userId: string;
  username: string;
  avatar: string | null;
  assignedCount: number;
  completedCount: number;
  totalEstimatedHours: number;
  totalActualHours: number;
  avgLeadTime: number;
}

const STATUS_LABELS: Record<string, string> = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
  blocked: '已阻塞',
};

const STATUS_COLORS: Record<string, string> = {
  todo: '#8c8c8c',
  in_progress: '#0891b2',
  done: '#52c41a',
  blocked: '#ff4d4f',
};

const PRIORITY_LABELS: Record<string, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

const CFD_COLORS: Record<string, string> = {
  done: '#52c41a',
  in_progress: '#0891b2',
  todo: '#8c8c8c',
  blocked: '#ff4d4f',
};

const AnalyticsPage: FC = () => {
  const { chartTheme } = useChartTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedProjectId = searchParams.get('projectId') || '';
  const selectedSprintId = searchParams.get('sprintId') || '';

  const [{ data: projects }, ...results] = useQueries({
    queries: [
      {
        queryKey: ['projects-select'],
        queryFn: async () => {
          const res = await api.get<ApiResponse<ProjectSimple[]>>('/api/projects', { params: { pageSize: 100 } });
          return (res.data.data || []) as ProjectSimple[];
        },
      },
      {
        queryKey: ['analytics-summary', selectedProjectId],
        queryFn: async () => {
          const params = selectedProjectId ? { projectId: selectedProjectId } : {};
          const res = await api.get<ApiResponse<SummaryData>>('/api/analytics/summary', { params });
          return res.data.data || null;
        },
        enabled: !!selectedProjectId,
      },
      {
        queryKey: ['analytics-throughput', selectedProjectId],
        queryFn: async () => {
          const params = selectedProjectId ? { projectId: selectedProjectId } : {};
          const res = await api.get<ApiResponse<ThroughputData>>('/api/analytics/throughput', { params });
          return res.data.data;
        },
        enabled: !!selectedProjectId,
      },
      {
        queryKey: ['analytics-lead-time', selectedProjectId],
        queryFn: async () => {
          const params = selectedProjectId ? { projectId: selectedProjectId } : {};
          const res = await api.get<ApiResponse<LeadTimeData>>('/api/analytics/lead-time', { params });
          return res.data.data;
        },
        enabled: !!selectedProjectId,
      },
      {
        queryKey: ['analytics-bottleneck', selectedProjectId],
        queryFn: async () => {
          const params = selectedProjectId ? { projectId: selectedProjectId } : {};
          const res = await api.get<ApiResponse<BottleneckData>>('/api/analytics/bottleneck', { params });
          return res.data.data;
        },
        enabled: !!selectedProjectId,
      },
    ],
  });

  // Sprint 列表
  const { data: sprints } = useQuery({
    queryKey: ['sprints-select', selectedProjectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<SprintSimple[]>>(`/api/projects/${selectedProjectId}/sprints`);
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  // 燃尽图数据
  const { data: burndown } = useQuery({
    queryKey: ['analytics-burndown', selectedProjectId, selectedSprintId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<BurndownData>>(
        `/api/projects/${selectedProjectId}/analytics/burndown`,
        { params: { sprintId: selectedSprintId } }
      );
      return res.data.data;
    },
    enabled: !!selectedProjectId && !!selectedSprintId,
  });

  // 燃起图数据
  const { data: burnup } = useQuery({
    queryKey: ['analytics-burnup', selectedProjectId, selectedSprintId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<BurnupData>>(
        `/api/projects/${selectedProjectId}/analytics/burnup`,
        { params: { sprintId: selectedSprintId } }
      );
      return res.data.data;
    },
    enabled: !!selectedProjectId && !!selectedSprintId,
  });

  // 累计流图数据
  const { data: cfdData } = useQuery({
    queryKey: ['analytics-cfd', selectedProjectId],
    queryFn: async () => {
      const endDate = dayjs().format('YYYY-MM-DD');
      const startDate = dayjs().subtract(30, 'day').format('YYYY-MM-DD');
      const res = await api.get<ApiResponse<CfdData>>(
        `/api/projects/${selectedProjectId}/analytics/cfd`,
        { params: { startDate, endDate, granularity: 'day' } }
      );
      return res.data.data;
    },
    enabled: !!selectedProjectId,
  });

  // 团队工作量数据
  const { data: teamWorkload } = useQuery({
    queryKey: ['analytics-team-workload', selectedProjectId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<TeamWorkloadItem[]>>(
        `/api/projects/${selectedProjectId}/analytics/team-workload`
      );
      return res.data.data || [];
    },
    enabled: !!selectedProjectId,
  });

  const [summaryRes, throughputRes, leadTimeRes, bottleneckRes] = results;
  const summary = summaryRes.data;
  const throughput = throughputRes.data;
  const leadTime = leadTimeRes.data;
  const bottleneck = bottleneckRes.data;
  const isLoading = summaryRes.isLoading || throughputRes.isLoading;

  const handleProjectChange = (value: string) => {
    setSearchParams({ projectId: value });
  };

  const handleSprintChange = (value: string) => {
    setSearchParams({ projectId: selectedProjectId, sprintId: value });
  };

  // ============ 图表配置 ============

  const throughputChart: EChartsOption = useMemo(() => {
    if (!throughput?.dailyThroughput?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 20, bottom: 30 },
      xAxis: {
        type: 'category',
        data: throughput.dailyThroughput.map((d) => d.date.substring(5)),
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: { type: 'value', minInterval: 1, name: '完成数' },
      series: [{
        type: 'bar',
        data: throughput.dailyThroughput.map((d) => d.count),
        itemStyle: { color: '#0891b2', borderRadius: [4, 4, 0, 0] },
        barWidth: '60%',
      }],
    };
  }, [throughput, chartTheme]);

  const leadTimeChart: EChartsOption = useMemo(() => {
    if (!leadTime?.leadTimes?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      grid: { left: 50, right: 20, top: 20, bottom: 30 },
      xAxis: {
        type: 'category',
        data: leadTime.leadTimes.map((d) => d.date.substring(5)),
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: { type: 'value', name: '天', minInterval: 1 },
      series: [{
        type: 'line',
        data: leadTime.leadTimes.map((d) => d.leadDays),
        smooth: true,
        lineStyle: { color: '#52c41a', width: 2 },
        areaStyle: { color: 'rgba(82, 196, 26, 0.1)' },
        itemStyle: { color: '#52c41a' },
        markLine: {
          silent: true,
          data: [{ yAxis: leadTime.avgLeadTime, label: { formatter: `均值: ${leadTime.avgLeadTime}天` } }],
          lineStyle: { color: '#ff4d4f', type: 'dashed' },
        },
      }],
    };
  }, [leadTime, chartTheme]);

  const bottleneckChart: EChartsOption = useMemo(() => {
    if (!bottleneck?.byStatus?.length) return {};
    const data = bottleneck.byStatus.filter((s) => s.status !== 'done');
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'item' },
      series: [{
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['50%', '55%'],
        data: data.map((s) => ({
          name: STATUS_LABELS[s.status] || s.status,
          value: s.count,
        })),
        itemStyle: {
          borderColor: '#fff',
          borderWidth: 2,
          borderRadius: 4,
        },
        label: { show: true, formatter: '{b}\n{d}%' },
        color: data.map((s) => STATUS_COLORS[s.status] || '#0891b2'),
      }],
    };
  }, [bottleneck, chartTheme]);

  const priorityChart: EChartsOption = useMemo(() => {
    if (!bottleneck?.byPriority?.length) return {};
    const byPriority = bottleneck.byPriority;
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      grid: { left: 50, right: 20, top: 10, bottom: 30 },
      xAxis: {
        type: 'category',
        data: byPriority.map((p) => PRIORITY_LABELS[p.priority] || p.priority),
      },
      yAxis: { type: 'value', minInterval: 1, name: '任务数' },
      series: [{
        type: 'bar',
        data: byPriority.map((p) => p.count),
        barWidth: '40%',
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: (params: { dataIndex: number }) => {
            const colors: Record<string, string> = { high: '#ff4d4f', medium: '#fa8c16', low: '#52c41a' };
            const p = byPriority[params.dataIndex];
            return p ? colors[p.priority] || '#0891b2' : '#0891b2';
          },
        },
      }],
    };
  }, [bottleneck, chartTheme]);

  // 燃尽图配置
  const burndownChart: EChartsOption = useMemo(() => {
    if (!burndown?.dates?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      legend: { data: ['理想燃尽', '实际燃尽'] },
      grid: { left: 50, right: 20, top: 40, bottom: 30 },
      xAxis: {
        type: 'category',
        data: burndown.dates.map((d) => d.substring(5)),
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: { type: 'value', name: '故事点', minInterval: 1 },
      series: [
        {
          name: '理想燃尽',
          type: 'line',
          data: burndown.idealLine,
          lineStyle: { color: '#8c8c8c', type: 'dashed', width: 2 },
          itemStyle: { color: '#8c8c8c' },
          symbol: 'none',
        },
        {
          name: '实际燃尽',
          type: 'line',
          data: burndown.actualLine,
          lineStyle: { color: '#0891b2', width: 2 },
          areaStyle: { color: 'rgba(8, 145, 178, 0.1)' },
          itemStyle: { color: '#0891b2' },
          smooth: true,
        },
      ],
    };
  }, [burndown, chartTheme]);

  // 燃起图配置
  const burnupChart: EChartsOption = useMemo(() => {
    if (!burnup?.dates?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      legend: { data: ['范围线', '完成线'] },
      grid: { left: 50, right: 20, top: 40, bottom: 30 },
      xAxis: {
        type: 'category',
        data: burnup.dates.map((d) => d.substring(5)),
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: { type: 'value', name: '故事点', minInterval: 1 },
      series: [
        {
          name: '范围线',
          type: 'line',
          data: burnup.scopeLine,
          lineStyle: { color: '#d97706', width: 2 },
          areaStyle: { color: 'rgba(217, 119, 6, 0.08)' },
          itemStyle: { color: '#d97706' },
        },
        {
          name: '完成线',
          type: 'line',
          data: burnup.completedLine,
          lineStyle: { color: '#52c41a', width: 2 },
          areaStyle: { color: 'rgba(82, 196, 26, 0.1)' },
          itemStyle: { color: '#52c41a' },
        },
      ],
    };
  }, [burnup, chartTheme]);

  // 累计流图配置
  const cfdChart: EChartsOption = useMemo(() => {
    if (!cfdData?.dates?.length || !cfdData?.statuses?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      legend: { data: cfdData.statuses.map((s) => s.label) },
      grid: { left: 50, right: 20, top: 40, bottom: 30 },
      xAxis: {
        type: 'category',
        data: cfdData.dates.map((d) => d.substring(5)),
        axisLabel: { fontSize: 10, rotate: 45 },
      },
      yAxis: { type: 'value', name: '任务数', minInterval: 1 },
      series: cfdData.statuses.map((s) => ({
        name: s.label,
        type: 'line',
        stack: 'total',
        areaStyle: { color: CFD_COLORS[s.key] ? `${CFD_COLORS[s.key]}33` : 'rgba(8,145,178,0.2)' },
        lineStyle: { color: CFD_COLORS[s.key] || '#0891b2', width: 1 },
        itemStyle: { color: CFD_COLORS[s.key] || '#0891b2' },
        data: s.data,
        symbol: 'none',
      })),
    };
  }, [cfdData, chartTheme]);

  // 团队工作量柱状图配置
  const teamWorkloadChart: EChartsOption = useMemo(() => {
    if (!teamWorkload?.length) return {};
    return {
      ...(chartTheme || {}),
      tooltip: { trigger: 'axis' },
      legend: { data: ['已分配', '已完成'] },
      grid: { left: 60, right: 20, top: 40, bottom: 30 },
      xAxis: {
        type: 'category',
        data: teamWorkload.map((m) => m.username),
        axisLabel: { fontSize: 11 },
      },
      yAxis: { type: 'value', name: '任务数', minInterval: 1 },
      series: [
        {
          name: '已分配',
          type: 'bar',
          data: teamWorkload.map((m) => m.assignedCount),
          itemStyle: { color: '#0891b2', borderRadius: [4, 4, 0, 0] },
        },
        {
          name: '已完成',
          type: 'bar',
          data: teamWorkload.map((m) => m.completedCount),
          itemStyle: { color: '#52c41a', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [teamWorkload, chartTheme]);

  const stuckColumns: ColumnsType<BottleneckData['stuckTasks'][number]> = [
    { title: '任务', dataIndex: 'title', key: 'title', ellipsis: true },
    { title: '状态', dataIndex: 'status', key: 'status', width: 90,
      render: (s: string) => <Tag color={STATUS_COLORS[s]}>{STATUS_LABELS[s] || s}</Tag> },
    { title: '停滞天数', dataIndex: 'staledDays', key: 'staledDays', width: 90,
      render: (d: number) => <Text type="danger">{d} 天</Text> },
    { title: '优先级', dataIndex: 'priority', key: 'priority', width: 70,
      render: (p: string) => <Tag>{PRIORITY_LABELS[p] || p}</Tag> },
  ];

  const workloadColumns: ColumnsType<TeamWorkloadItem> = [
    { title: '成员', dataIndex: 'username', key: 'username', width: 100 },
    { title: '已分配', dataIndex: 'assignedCount', key: 'assignedCount', width: 80,
      render: (v: number) => <Text strong>{v}</Text> },
    { title: '已完成', dataIndex: 'completedCount', key: 'completedCount', width: 80,
      render: (v: number) => <Text style={{ color: '#52c41a' }}>{v}</Text> },
    { title: '预估工时', dataIndex: 'totalEstimatedHours', key: 'totalEstimatedHours', width: 90,
      render: (v: number) => `${v}h` },
    { title: '实际工时', dataIndex: 'totalActualHours', key: 'totalActualHours', width: 90,
      render: (v: number) => `${v}h` },
    { title: '平均交付周期', dataIndex: 'avgLeadTime', key: 'avgLeadTime', width: 110,
      render: (v: number) => `${v}天` },
  ];

  if (!selectedProjectId) {
    return (
      <div>
        <Title level={3} style={{ marginBottom: 24 }}>
          <DashboardOutlined /> 团队效率分析
        </Title>
        <Card>
          <Empty description="请先选择一个项目">
            <Select
              showSearch
              placeholder="选择项目"
              style={{ width: 300, marginTop: 16 }}
              filterOption={(input, option) =>
                (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
              }
              options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
              onChange={handleProjectChange}
            />
          </Empty>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <Space>
          <DashboardOutlined style={{ fontSize: 24, color: '#9333ea' }} />
          <Title level={3} style={{ margin: 0 }}>团队效率分析</Title>
        </Space>
        <Space>
          <Select
            value={selectedProjectId}
            showSearch
            style={{ width: 200 }}
            placeholder="选择项目"
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={(projects || []).map((p) => ({ value: p.id, label: p.name }))}
            onChange={handleProjectChange}
          />
          <Select
            value={selectedSprintId || undefined}
            style={{ width: 200 }}
            placeholder="选择Sprint"
            allowClear
            showSearch
            filterOption={(input, option) =>
              (option?.label as string)?.toLowerCase().includes(input.toLowerCase())
            }
            options={(sprints || []).map((s) => ({
              value: s.id,
              label: s.name,
            }))}
            onChange={handleSprintChange}
          />
        </Space>
      </div>

      {/* 摘要卡片 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="总任务" value={summary?.totalTasks || 0} prefix={<DashboardOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="已完成" value={summary?.doneTasks || 0} prefix={<CheckCircleOutlined />} styles={{ content: { color: '#52c41a' } }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="完成率" value={summary?.completionRate || 0} suffix="%" styles={{ content: { color: '#0891b2' } }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="平均交付周期" value={summary?.avgLeadTime || 0} suffix="天" prefix={<FieldTimeOutlined />} />
          </Card>
        </Col>
      </Row>

      <Spin spinning={isLoading}>
        {/* 吞吐量 + 交付周期 */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={12}>
            <Card title={<span><RiseOutlined /> 日吞吐量（近30天）</span>} size="small">
              {throughput?.dailyThroughput?.length ? (
                <LazyChart option={throughputChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title={<span><FieldTimeOutlined /> 交付周期趋势（近60天）</span>} size="small">
              {leadTime?.leadTimes?.length ? (
                <LazyChart option={leadTimeChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />}
            </Card>
          </Col>
        </Row>

        {/* 燃尽图 + 燃起图 */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={12}>
            <Card title={<span><FallOutlined /> Sprint燃尽图</span>} size="small">
              {selectedSprintId ? (
                burndown?.dates?.length ? (
                  <>
                    {burndown.message && <Text type="warning" style={{ display: 'block', marginBottom: 8 }}>{burndown.message}</Text>}
                    <LazyChart option={burndownChart} style={{ height: 300 }} />
                    <div style={{ marginTop: 8, textAlign: 'center' }}>
                      <Space>
                        <Tag color="blue">总故事点: {burndown.totalPoints}</Tag>
                        <Tag color="green">已完成: {burndown.completedPoints}</Tag>
                      </Space>
                    </div>
                  </>
                ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无燃尽图数据" />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="请选择Sprint" />}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title={<span><RiseOutlined /> Sprint燃起图</span>} size="small">
              {selectedSprintId ? (
                burnup?.dates?.length ? (
                  <>
                    {burnup.message && <Text type="warning" style={{ display: 'block', marginBottom: 8 }}>{burnup.message}</Text>}
                    <LazyChart option={burnupChart} style={{ height: 300 }} />
                  </>
                ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无燃起图数据" />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="请选择Sprint" />}
            </Card>
          </Col>
        </Row>

        {/* 累计流图 + 团队工作量 */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={12}>
            <Card title={<span><LineChartOutlined /> 累计流图（近30天）</span>} size="small">
              {cfdData?.dates?.length ? (
                <LazyChart option={cfdChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title={<span><TeamOutlined /> 团队工作量对比</span>} size="small">
              {teamWorkload?.length ? (
                <LazyChart option={teamWorkloadChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />}
            </Card>
          </Col>
        </Row>

        {/* 瓶颈分析 + 优先级分布 */}
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={12}>
            <Card title={<span><WarningOutlined /> 瓶颈分析（未完成任务分布）</span>} size="small">
              {bottleneck?.byStatus?.length ? (
                <LazyChart option={bottleneckChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无阻塞任务" />}
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title={<span><SyncOutlined /> 排队优先级分布</span>} size="small">
              {bottleneck?.byPriority?.length ? (
                <LazyChart option={priorityChart} style={{ height: 300 }} />
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />}
            </Card>
          </Col>
        </Row>

        {/* 团队工作量表格 */}
        {teamWorkload?.length > 0 && (
          <Card
            title={<span><BarChartOutlined /> 团队工作量详情</span>}
            size="small"
            style={{ marginBottom: 16 }}
          >
            <Table
              columns={workloadColumns}
              dataSource={teamWorkload}
              rowKey="userId"
              pagination={false}
              size="small"
              locale={{ emptyText: '暂无数据' }}
            />
          </Card>
        )}

        {/* 停滞任务列表 */}
        {bottleneck?.stuckTasks?.length > 0 && (
          <Card
            title={<span><WarningOutlined /> 停滞任务（超7天未更新）</span>}
            size="small"
          >
            <Table
              columns={stuckColumns}
              dataSource={bottleneck.stuckTasks}
              rowKey="id"
              pagination={false}
              size="small"
              locale={{ emptyText: '无停滞任务' }}
            />
          </Card>
        )}
      </Spin>
    </div>
  );
};

export default AnalyticsPage;
